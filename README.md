# SupplementAI

Upload a carrier estimate and a contractor estimate (PDFs) plus photos. The app reads both, lists what the carrier missed, checks photos against a roofing checklist, and drafts a supplement letter.

Built with Next.js 16 (App Router), Supabase (auth, Postgres, private Storage), DeepSeek (text) and OpenAI (photos).
`LEARNING.md` explains every step and file (in Roman Urdu).

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
npm test                     # unit tests for the comparison math and PDF chunking
npm run lint && npm run build
```

| Variable | Where to get it | Needed for |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase, Project Settings, API | everything |
| `SUPABASE_SERVICE_ROLE_KEY` | same page. **Server only, never public** | reading PDFs, comparing, letter |
| `DEEPSEEK_API_KEY` | DeepSeek platform | reading PDFs, matching, letter |
| `OPENAI_API_KEY` | OpenAI platform | photo check |

Database: run the files in `supabase/migrations/` in order (they are already applied to the `supplement-ai` project).
In Supabase, Authentication, Sign In / Providers, Email: turn **Confirm email** off, or new users must confirm by email first.

## Deploy to Vercel

The Vercel project `supplement-ai` is already linked to this repo. `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set there. Add the three secrets yourself in the Vercel dashboard (Project, Settings, Environment Variables): `SUPABASE_SERVICE_ROLE_KEY`, `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`. Pushes to a branch create a preview deployment; pushes to `main` deploy production.

1. Import the GitHub repo in Vercel (framework: Next.js, no extra build settings).
2. Add all five variables above in Project Settings, Environment Variables. Do not prefix the secret ones with `NEXT_PUBLIC_`.
3. In Supabase, Authentication, URL Configuration: set **Site URL** to your Vercel URL and add `https://YOUR-DOMAIN/auth/callback` to **Redirect URLs**.
4. Deploy, then sign up and run one real claim end to end.

Notes:
- The AI routes set `maxDuration` (300 s for reading PDFs). Check your Vercel plan's function time limit; if it is lower, long PDFs will time out.
- Uploads go straight from the browser to Supabase Storage, so Vercel's request size limit does not apply to PDFs and photos.

## Safety limits already in place

- Every AI route checks the user owns the claim (RLS) before the service-role key is used.
- Spending guard (`lib/limits.ts`): an AI route is refused once a claim has used $2 of AI, or a user has made 400 AI calls in 24 hours. Costs are estimates from `lib/ai/llm.ts`.
- Security headers (`next.config.ts`).
- Letter PDF with company logo: `lib/letter-pdf.ts` (Helvetica, Latin-1 only; other characters print as "?").

## Known limitations

- Scanned (image-only) PDFs are rejected; there is no OCR.
- If a request is killed mid-run (timeout or crash), the claim shows a "stopped before finishing" note and can be re-run after 6 minutes (`lib/pipeline/stale.ts`). The claim keeps the `processing` badge until then. Work is still done inside the request; a job queue would let long runs survive timeouts.
- Dollar values are estimates; photo findings carry no value until priced.
