// POST /api/claims/:id/extract -> read the uploaded PDFs and save the line items (Step 2).
import { z } from "zod";
import { getAuthed, unauthorized } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAiBudget } from "@/lib/limits";
import { hasLiveRun } from "@/lib/pipeline/stale";
import { extractClaim } from "@/lib/pipeline/extract";

export const maxDuration = 300; // AI calls on long PDFs can take a while

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getAuthed();
  if (!user) return unauthorized();

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Bad claim id" }, { status: 400 });

  // Ownership check with the USER client (RLS). Only after this passes do we use the admin client.
  const { data: claim } = await supabase.from("claims").select("id").eq("id", id).maybeSingle();
  if (!claim) return Response.json({ error: "Claim not found" }, { status: 404 });
  // Block only a run that is really still going. A step stuck on "running" for longer than any request can last
  // was killed mid-way, so we let the user start again (this also un-sticks a claim left on "processing").
  const { data: steps } = await supabase.from("pipeline_steps").select("status, created_at").eq("claim_id", id);
  if (hasLiveRun(steps ?? [])) {
    return Response.json({ error: "Already running. Wait for it to finish, then refresh." }, { status: 409 });
  }

  const admin = createAdminClient();
  const blocked = await checkAiBudget(admin, user.id, id);
  if (blocked) return Response.json({ error: blocked }, { status: 429 });

  try {
    const counts = await extractClaim(admin, id);
    return Response.json({ ok: true, counts });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Extraction failed" }, { status: 500 });
  }
}
