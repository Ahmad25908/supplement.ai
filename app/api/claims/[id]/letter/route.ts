// POST /api/claims/:id/letter -> (re)generate the supplement letter draft (Step 4).
// Saving edits and "reviewed" is done from the browser under RLS (the letters table allows the owner to write).
import { z } from "zod";
import { getAuthed, unauthorized } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAiBudget } from "@/lib/limits";
import { generateLetter } from "@/lib/pipeline/letter";

export const maxDuration = 60;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getAuthed();
  if (!user) return unauthorized();

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Bad claim id" }, { status: 400 });

  const { data: claim } = await supabase.from("claims").select("id").eq("id", id).maybeSingle();
  if (!claim) return Response.json({ error: "Claim not found" }, { status: 404 });

  const admin = createAdminClient();
  const blocked = await checkAiBudget(admin, user.id, id);
  if (blocked) return Response.json({ error: blocked }, { status: 429 });

  try {
    await generateLetter(admin, id);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Letter failed" }, { status: 500 });
  }
}
