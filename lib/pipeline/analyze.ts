// Step 3: compare contractor line items against carrier line items and save findings.
//   1. match items by code (exact), then by description (AI, for the leftovers)
//   2. DETERMINISTIC math decides what is missing / short on quantity / short on price (no AI guessing numbers)
//   3. every finding gets a plain-language reason; dollar values are ESTIMATES with their source named
// Admin client; the caller MUST already have checked ownership.
import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callJson } from "@/lib/ai/llm";
import { buildFindings, norm, type Item } from "./findings";

const matchSchema = z.object({ matches: z.array(z.object({ contractor: z.number().int(), carrier: z.number().int() })) });

const MATCH_SYSTEM = `You match line items from a contractor's roofing estimate to the SAME work in an insurance carrier's estimate.
Return ONLY JSON: {"matches":[{"contractor":number,"carrier":number}]} using the index numbers given.
Rules: match only when both lines describe the same work/material (wording and codes may differ). Each index is used at most once. If unsure, do NOT match. No match for an item is fine.`;

async function aiMatch(admin: SupabaseClient, claimId: string, contractor: Item[], carrier: Item[]) {
  if (!contractor.length || !carrier.length) return [] as [Item, Item][];
  const fmt = (list: Item[]) =>
    list.map((it, i) => `${i}: ${it.code ? `[${it.code}] ` : ""}${it.description}${it.unit ? ` (${it.unit})` : ""}`).join("\n");
  const raw = await callJson({
    admin,
    claimId,
    step: "match",
    system: MATCH_SYSTEM,
    user: `CONTRACTOR ITEMS:\n${fmt(contractor)}\n\nCARRIER ITEMS:\n${fmt(carrier)}`,
  });
  const parsed = matchSchema.safeParse(raw);
  if (!parsed.success) throw new Error("AI matching answer had the wrong shape");
  const usedC = new Set<number>();
  const usedK = new Set<number>();
  const pairs: [Item, Item][] = [];
  for (const m of parsed.data.matches) {
    const c = contractor[m.contractor];
    const k = carrier[m.carrier];
    if (!c || !k || usedC.has(m.contractor) || usedK.has(m.carrier)) continue; // ignore bad/duplicate indices
    usedC.add(m.contractor);
    usedK.add(m.carrier);
    pairs.push([c, k]);
  }
  return pairs;
}

export async function analyzeClaim(admin: SupabaseClient, claimId: string) {
  const { data, error } = await admin.from("line_items").select("*").eq("claim_id", claimId).order("created_at");
  if (error) throw new Error(error.message);
  const items = (data ?? []) as Item[];
  const contractor = items.filter((i) => i.source === "contractor");
  const carrier = items.filter((i) => i.source === "carrier");
  if (!contractor.length || !carrier.length) throw new Error("Read the PDFs first: need line items from both estimates.");

  await admin.from("claims").update({ status: "processing" }).eq("id", claimId);
  await admin
    .from("pipeline_steps")
    .upsert({ claim_id: claimId, step: "analyze", status: "running", output: null, error: null, created_at: new Date().toISOString() }, { onConflict: "claim_id,step" });

  try {
    // 1) exact code matches
    const pairs: [Item, Item][] = [];
    const freeCarrier = new Map<string, Item[]>();
    for (const k of carrier) if (norm(k.code)) (freeCarrier.get(norm(k.code)) ?? freeCarrier.set(norm(k.code), []).get(norm(k.code))!).push(k);
    const leftContractor: Item[] = [];
    const usedCarrier = new Set<string>();
    for (const c of contractor) {
      const k = norm(c.code) ? freeCarrier.get(norm(c.code))?.find((x) => !usedCarrier.has(x.id)) : undefined;
      if (k) {
        usedCarrier.add(k.id);
        pairs.push([c, k]);
      } else leftContractor.push(c);
    }
    // 2) AI description matches for the leftovers
    const leftCarrier = carrier.filter((k) => !usedCarrier.has(k.id));
    const aiPairs = await aiMatch(admin, claimId, leftContractor, leftCarrier);
    const matchedC = new Set(aiPairs.map(([c]) => c.id));
    pairs.push(...aiPairs);
    const missing = leftContractor.filter((c) => !matchedC.has(c.id));

    const findings = buildFindings(claimId, pairs, missing);

    await admin.from("findings").delete().eq("claim_id", claimId); // also removes photo/checklist findings...
    await admin.from("pipeline_steps").delete().eq("claim_id", claimId).eq("step", "photos"); // ...so the photo check must be run again
    if (findings.length) {
      const { error: insErr } = await admin.from("findings").insert(findings);
      if (insErr) throw new Error(insErr.message);
    }
    const output = {
      matched: pairs.length,
      missing: findings.filter((f) => f.kind === "missing").length,
      qty_gap: findings.filter((f) => f.kind === "qty_gap").length,
      price_gap: findings.filter((f) => f.kind === "price_gap").length,
    };
    await admin
      .from("pipeline_steps")
      .upsert({ claim_id: claimId, step: "analyze", status: "done", output, error: null }, { onConflict: "claim_id,step" });
    await admin.from("claims").update({ status: "ready" }).eq("id", claimId);
    return output;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await admin
      .from("pipeline_steps")
      .upsert({ claim_id: claimId, step: "analyze", status: "failed", error: message }, { onConflict: "claim_id,step" });
    await admin.from("claims").update({ status: "failed" }).eq("id", claimId);
    throw e;
  }
}
