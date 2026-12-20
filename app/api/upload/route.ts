// Uploading works in 3 steps (so big PDFs never pass through our server, which Vercel limits to ~4.5 MB):
//   1. POST  /api/upload  {claimId, files:[{type,name,size,contentType}]}
//        -> we check the rules, save a row per file in the `files` table,
//           and return a one-time signed upload URL (token) for each file.
//   2. The BROWSER uploads each file straight to Supabase Storage using that token.
//   3. PATCH /api/upload  {claimId, fileIds}  -> we mark those files as uploaded=true.
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { getAuthed, unauthorized } from "@/lib/api";
import { ALLOWED_MIME, BUCKET, FILE_TYPES, MAX_FILE_BYTES, MAX_PHOTOS } from "@/lib/constants";

const createSchema = z.object({
  claimId: z.string().uuid(),
  files: z
    .array(
      z.object({
        type: z.enum(FILE_TYPES),
        name: z.string().min(1).max(200),
        size: z.number().int().positive().max(MAX_FILE_BYTES, "File is larger than 25 MB"),
        contentType: z.string(),
      })
    )
    .min(1)
    .max(MAX_PHOTOS + 3),
});

const confirmSchema = z.object({ claimId: z.string().uuid(), fileIds: z.array(z.string().uuid()).min(1) });

// "My Roof (1).pdf" -> "My_Roof_1_.pdf" : safe for storage paths.
const safeName = (name: string) => name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-100);

export async function POST(request: Request) {
  const { supabase, user } = await getAuthed();
  if (!user) return unauthorized();

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { claimId, files } = parsed.data;

  // Business rules
  for (const f of files) {
    if (!ALLOWED_MIME[f.type].includes(f.contentType)) {
      return Response.json({ error: `"${f.name}": wrong file type for ${f.type}` }, { status: 400 });
    }
  }
  const count = (t: string) => files.filter((f) => f.type === t).length;
  if (count("carrier") !== 1 || count("contractor") !== 1) {
    return Response.json({ error: "Exactly one carrier estimate and one contractor estimate are required" }, { status: 400 });
  }
  if (count("measurement") > 1) return Response.json({ error: "Only one measurement report allowed" }, { status: 400 });
  if (count("photo") > MAX_PHOTOS) return Response.json({ error: `Max ${MAX_PHOTOS} photos` }, { status: 400 });

  // Does this claim exist AND belong to me? (RLS hides other people's claims.)
  const { data: claim } = await supabase.from("claims").select("id").eq("id", claimId).maybeSingle();
  if (!claim) return Response.json({ error: "Claim not found" }, { status: 404 });

  const uploads = [];
  for (const f of files) {
    const path = `${user.id}/${claimId}/${f.type}/${randomUUID()}-${safeName(f.name)}`;

    const { data: row, error: insertError } = await supabase
      .from("files")
      .insert({
        claim_id: claimId,
        type: f.type,
        storage_path: path,
        original_name: f.name,
        mime_type: f.contentType,
        size_bytes: f.size,
      })
      .select("id")
      .single();
    if (insertError) return Response.json({ error: insertError.message }, { status: 500 });

    const { data: signed, error: signError } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
    if (signError) return Response.json({ error: signError.message }, { status: 500 });

    uploads.push({ fileId: row.id, type: f.type, path, token: signed.token });
  }
  return Response.json({ uploads });
}

export async function PATCH(request: Request) {
  const { supabase, user } = await getAuthed();
  if (!user) return unauthorized();

  const parsed = confirmSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });

  const { error } = await supabase
    .from("files")
    .update({ uploaded: true })
    .eq("claim_id", parsed.data.claimId)
    .in("id", parsed.data.fileIds);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
