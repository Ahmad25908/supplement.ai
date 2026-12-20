-- SupplementAI: initial schema
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- (The "users" table already exists inside Supabase as auth.users.)

-- ============ TABLES ============

-- One company profile per user (name, logo, letter signature).
create table public.companies (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text not null default '',
  logo_path  text,
  signature  text not null default '',
  updated_at timestamptz not null default now()
);

create table public.claims (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  address    text not null,
  status     text not null default 'draft'
             check (status in ('draft','processing','ready','sent','failed')),
  created_at timestamptz not null default now()
);
create index claims_user_idx on public.claims(user_id, created_at desc);

create table public.files (
  id            uuid primary key default gen_random_uuid(),
  claim_id      uuid not null references public.claims(id) on delete cascade,
  type          text not null check (type in ('carrier','contractor','measurement','photo')),
  storage_path  text not null,
  original_name text not null,
  mime_type     text not null,
  size_bytes    bigint not null,
  uploaded      boolean not null default false,  -- becomes true after the browser finishes uploading
  created_at    timestamptz not null default now()
);
create index files_claim_idx on public.files(claim_id);

create table public.line_items (
  id          uuid primary key default gen_random_uuid(),
  claim_id    uuid not null references public.claims(id) on delete cascade,
  source      text not null check (source in ('carrier','contractor')),
  code        text,
  description text not null,
  quantity    numeric,
  unit        text,
  unit_price  numeric,
  total       numeric,
  created_at  timestamptz not null default now()
);
create index line_items_claim_idx on public.line_items(claim_id);

create table public.findings (
  id           uuid primary key default gen_random_uuid(),
  claim_id     uuid not null references public.claims(id) on delete cascade,
  kind         text not null check (kind in ('missing','qty_gap','price_gap')),
  item         text not null,
  code         text,
  quantity     numeric,
  unit         text,
  est_value    numeric,  -- ESTIMATE only; null when no price source exists
  value_source text check (value_source in ('contractor_estimate','carrier_estimate','needs_pricing')),
  reason       text not null,  -- every finding must explain itself
  photo_id     uuid references public.files(id) on delete set null,
  from_checklist boolean not null default false,
  created_at   timestamptz not null default now()
);
create index findings_claim_idx on public.findings(claim_id);

create table public.letters (
  claim_id   uuid primary key references public.claims(id) on delete cascade,
  body       text not null default '',
  reviewed   boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.ai_usage (
  id            uuid primary key default gen_random_uuid(),
  claim_id      uuid not null references public.claims(id) on delete cascade,
  step          text not null,
  provider      text not null,
  model         text not null,
  input_tokens  integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd      numeric(12,6) not null default 0,
  created_at    timestamptz not null default now()
);
create index ai_usage_claim_idx on public.ai_usage(claim_id);

-- Output of every pipeline step, saved as JSON (for debugging and "resume").
create table public.pipeline_steps (
  id         uuid primary key default gen_random_uuid(),
  claim_id   uuid not null references public.claims(id) on delete cascade,
  step       text not null,
  status     text not null check (status in ('running','done','failed')),
  output     jsonb,
  error      text,
  created_at timestamptz not null default now(),
  unique (claim_id, step)
);

-- ============ AUTO-CREATE COMPANY ROW ON SIGNUP ============

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.companies (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ ROW LEVEL SECURITY ============
-- Rule of the house: a user can only touch rows that belong to them.

alter table public.companies      enable row level security;
alter table public.claims         enable row level security;
alter table public.files          enable row level security;
alter table public.line_items     enable row level security;
alter table public.findings       enable row level security;
alter table public.letters        enable row level security;
alter table public.ai_usage       enable row level security;
alter table public.pipeline_steps enable row level security;

create policy companies_own on public.companies for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy claims_own on public.claims for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Child tables: allowed if the parent claim belongs to the user.
create policy files_own on public.files for all
  using (exists (select 1 from public.claims c where c.id = files.claim_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.claims c where c.id = files.claim_id and c.user_id = auth.uid()));

create policy letters_own on public.letters for all
  using (exists (select 1 from public.claims c where c.id = letters.claim_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.claims c where c.id = letters.claim_id and c.user_id = auth.uid()));

-- Written only by the server pipeline (service role bypasses RLS); users may read.
create policy line_items_read on public.line_items for select
  using (exists (select 1 from public.claims c where c.id = line_items.claim_id and c.user_id = auth.uid()));
create policy findings_read on public.findings for select
  using (exists (select 1 from public.claims c where c.id = findings.claim_id and c.user_id = auth.uid()));
create policy ai_usage_read on public.ai_usage for select
  using (exists (select 1 from public.claims c where c.id = ai_usage.claim_id and c.user_id = auth.uid()));
create policy pipeline_steps_read on public.pipeline_steps for select
  using (exists (select 1 from public.claims c where c.id = pipeline_steps.claim_id and c.user_id = auth.uid()));

-- ============ STORAGE (private bucket) ============
-- Files live at: <user_id>/<claim_id>/<type>/<uuid>-<filename>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('claim-files', 'claim-files', false, 26214400,
        array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy claim_files_select on storage.objects for select to authenticated
  using (bucket_id = 'claim-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy claim_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'claim-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy claim_files_update on storage.objects for update to authenticated
  using (bucket_id = 'claim-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy claim_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'claim-files' and (storage.foldername(name))[1] = auth.uid()::text);
