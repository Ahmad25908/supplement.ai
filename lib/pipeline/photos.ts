// Step 6: look at the uploaded photos and flag checklist items that a photo shows but the carrier estimate lacks.
//   The AI may only answer with ids from CHECKLIST (+ a short evidence sentence). It never invents items or prices.
//   Code then drops anything the carrier already pays for or that is already a finding, and saves the rest with
//   from_checklist=true, photo_id set, and value_source "needs_pricing" (no dollar guess).
// Needs the vision model, so it uses OpenAI. Admin client; caller MUST already have checked ownership.
import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET, CHECKLIST } from "@/lib/constants";
import { callJson } from "@/lib/ai/llm";

const MODEL = "gpt-4o-mini";
const CONCURRENCY = 3;
const IDS = CHECKLIST.map((c) => c.id) as [string, ...string[]];
const answerSchema = z.object({ items: z.array(z.object({ id: z.enum(IDS), evidence: z.string().min(5).max(300) })) });

const SYSTEM = `You inspect one photo of a roof/property for a roofing insurance supplement.
Return ONLY JSON: {"items":[{"id":string,"evidence":string}]}.
Choose "id" ONLY from this checklist, and ONLY if the photo clearly shows the condition described:
${CHECKLIST.map((c) => `- ${c.id}: ${c.name} (${c.hint})`).join("\n")}
"evidence" is one short sentence saying what you can see in the photo. If nothing on the checklist is clearly visible, return {"items":[]}. Never guess; do not mention prices or amounts.`;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

async function mapLimit<T, R>(list: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i]);
      }
    })
  );
  return out;
}

export async function photosClaim(admin: SupabaseClient, claimId: string) {
  const { data: photos } = await admin
    .from("files")
    .select("id, storage_path, original_name")
    .eq("claim_id", claimId)
    .eq("type", "photo")
    .eq("uploaded", true)
    .order("created_at");
  if (!photos?.length) throw new Error("No uploaded photos on this claim.");

  const [{ data: carrier }, { data: existing }] = await Promise.all([
    admin.from("line_items").select("code, description").eq("claim_id", claimId).eq("source", "carrier"),
    admin.from("findings").select("item, code").eq("claim_id", claimId).eq("from_checklist", false),
  ]);
  if (!carrier?.length) throw new Error("Read the PDFs and compare the estimates first.");
  const carrierText = norm(carrier.map((c) => `${c.code ?? ""} ${c.description}`).join(" "));
  const findingText = norm((existing ?? []).map((f) => `${f.code ?? ""} ${f.item}`).join(" "));

  await admin
    .from("pipeline_steps")
    .upsert({ claim_id: claimId, step: "photos", status: "running", output: null, error: null, created_at: new Date().toISOString() }, { onConflict: "claim_id,step" });

  try {
    const seen = await mapLimit(photos, CONCURRENCY, async (p) => {
      const { data: signed, error } = await admin.storage.from(BUCKET).createSignedUrl(p.storage_path, 600);
      if (error || !signed) throw new Error(`Could not read photo ${p.original_name}: ${error?.message}`);
      const raw = await callJson({
        admin, claimId, step: "photos", provider: "openai", model: MODEL,
        system: SYSTEM, user: "Inspect this photo.", images: [signed.signedUrl],
      });
      const parsed = answerSchema.safeParse(raw);
      if (!parsed.success) throw new Error(`AI answer for ${p.original_name} had the wrong shape`);
      return parsed.data.items.map((it) => ({ ...it, photo: p }));
    });

    // First photo that shows an item wins; one finding per checklist item.
    const byId = new Map<string, { evidence: string; photo: (typeof photos)[number] }>();
    for (const it of seen.flat()) if (!byId.has(it.id)) byId.set(it.id, { evidence: it.evidence, photo: it.photo });

    const rows = [];
    let skipped = 0;
    for (const [id, hit] of byId) {
      const item = CHECKLIST.find((c) => c.id === id)!;
      const covered = item.keywords.some((k) => carrierText.includes(k) || findingText.includes(k));
      if (covered) { skipped++; continue; }
      rows.push({
        claim_id: claimId,
        kind: "missing",
        item: item.name,
        code: null,
        quantity: null,
        unit: null,
        est_value: null,
        value_source: "needs_pricing",
        reason: `Photo "${hit.photo.original_name}" shows: ${hit.evidence.trim()} No matching line was found in the carrier estimate. Quantity and price still need to be determined.`,
        photo_id: hit.photo.id,
        from_checklist: true,
      });
    }

    await admin.from("findings").delete().eq("claim_id", claimId).eq("from_checklist", true);
    if (rows.length) {
      const { error } = await admin.from("findings").insert(rows);
      if (error) throw new Error(error.message);
    }
    const output = { photos: photos.length, flagged: rows.length, already_covered: skipped };
    await admin
      .from("pipeline_steps")
      .upsert({ claim_id: claimId, step: "photos", status: "done", output, error: null }, { onConflict: "claim_id,step" });
    return output;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await admin
      .from("pipeline_steps")
      .upsert({ claim_id: claimId, step: "photos", status: "failed", error: message }, { onConflict: "claim_id,step" });
    throw e;
  }
}
