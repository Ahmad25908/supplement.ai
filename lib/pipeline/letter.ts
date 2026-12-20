// Step 4: write the supplement letter.
// The AI writes ONLY an opening and closing paragraph. The list of items and every number in it is built by code
// from the findings table, so the letter can never contain a dollar figure the analysis did not produce.
// Admin client; the caller MUST already have checked ownership.
import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callJson } from "@/lib/ai/llm";

const answerSchema = z.object({ intro: z.string().min(20), closing: z.string().min(20) });

const SYSTEM = `You write the opening and closing paragraphs of a professional supplement request letter from a roofing contractor to an insurance carrier.
Return ONLY JSON: {"intro":string,"closing":string}.
Rules:
- Polite, firm, factual. Plain text, no markdown, no greeting line, no sign-off, no list of items (those are added separately).
- intro: 2-3 sentences. Say the contractor reviewed the carrier's estimate for the property and found items that appear to be omitted or underpaid, listed below.
- closing: 2-3 sentences. Ask the carrier to review the items, issue a revised estimate, and contact the contractor with questions.
- Do NOT write any dollar amounts, quantities, dates, claim numbers, or names. Do not threaten legal action.`;

const KIND = { missing: "Item not included in the carrier estimate", qty_gap: "Quantity shortfall", price_gap: "Unit price below market/contractor price" } as const;
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export async function generateLetter(admin: SupabaseClient, claimId: string) {
  const [{ data: claim }, { data: findings }] = await Promise.all([
    admin.from("claims").select("address, user_id").eq("id", claimId).single(),
    admin.from("findings").select("*").eq("claim_id", claimId).order("est_value", { ascending: false, nullsFirst: false }),
  ]);
  if (!claim) throw new Error("Claim not found");
  if (!findings?.length) throw new Error("No findings yet. Run the comparison first (or there is nothing to request).");
  const { data: company } = await admin.from("companies").select("name, signature").eq("user_id", claim.user_id).maybeSingle();

  const raw = await callJson({ admin, claimId, step: "letter", system: SYSTEM, user: `Property: ${claim.address}\nNumber of items: ${findings.length}` });
  const parsed = answerSchema.safeParse(raw);
  if (!parsed.success) throw new Error("AI letter answer had the wrong shape");

  const date = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const total = findings.reduce((s, f) => s + (f.est_value == null ? 0 : Number(f.est_value)), 0);
  const lines = findings.map((f, i) => {
    const qty = f.quantity != null ? `${f.quantity}${f.unit ? ` ${f.unit}` : ""}` : null;
    const value = f.est_value != null ? usd(Number(f.est_value)) : "pricing to be determined";
    return `${i + 1}. ${f.item}${f.code ? ` [${f.code}]` : ""}${qty ? `, ${qty}` : ""}: ${value}\n   ${KIND[f.kind as keyof typeof KIND]}. ${f.reason}`;
  });

  const body = [
    company?.name || "[Your company name]",
    date,
    "",
    "To: Claims Department",
    `RE: Supplement request for ${claim.address}`,
    "",
    "To Whom It May Concern:",
    "",
    parsed.data.intro.trim(),
    "",
    ...lines,
    "",
    `Estimated total of the items above: ${usd(total)}${findings.some((f) => f.est_value == null) ? " (not including items whose pricing is still to be determined)" : ""}.`,
    "",
    parsed.data.closing.trim(),
    "",
    "Sincerely,",
    company?.signature || company?.name || "[Your name]",
  ].join("\n");

  // reviewed=false again: new text must be read by a human before it goes out.
  const { error } = await admin
    .from("letters")
    .upsert({ claim_id: claimId, body, reviewed: false, updated_at: new Date().toISOString() }, { onConflict: "claim_id" });
  if (error) throw new Error(error.message);
  return body;
}
