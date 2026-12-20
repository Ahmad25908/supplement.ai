// POST /api/claims/:id/photos -> check photos against the checklist (Step 6).
import { z } from "zod";
import { getAuthed, unauthorized } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAiBudget } from "@/lib/limits";
import { photosClaim } from "@/lib/pipeline/photos";

export const maxDuration = 300; // photo AI calls can take a while

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getAuthed();
  if (!user) return unauthorized();

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Bad claim id" }, { status: 400 });

  // Ownership check with the USER client (RLS). Only after this passes do we use the admin client.
  const { data: claim } = await supabase.from("claims").select("id, status").eq("id", id).maybeSingle();
  if (!claim) return Response.json({ error: "Claim not found" }, { status: 404 });
  if (claim.status === "processing") return Response.json({ error: "Already running" }, { status: 409 });

  const admin = createAdminClient();
  const blocked = await checkAiBudget(admin, user.id, id);
  if (blocked) return Response.json({ error: blocked }, { status: 429 });

  try {
    const counts = await photosClaim(admin, id);
    return Response.json({ ok: true, counts });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Photo check failed" }, { status: 500 });
  }
}
