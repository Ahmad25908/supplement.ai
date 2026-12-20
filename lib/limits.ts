// Spending guard for the AI endpoints. Without it, one bug or one abusive account could run up the AI bill.
// Checked BEFORE each AI step, after the ownership check. Uses the admin client (ai_usage is write-protected).
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const MAX_COST_PER_CLAIM_USD = 2; // one claim should cost a few cents; this only stops runaways
export const MAX_CALLS_PER_USER_PER_DAY = 400;

export async function checkAiBudget(admin: SupabaseClient, userId: string, claimId: string): Promise<string | null> {
  const { data: perClaim } = await admin.from("ai_usage").select("cost_usd").eq("claim_id", claimId);
  const spent = (perClaim ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
  if (spent >= MAX_COST_PER_CLAIM_USD) {
    return `This claim has reached its AI spending limit ($${MAX_COST_PER_CLAIM_USD}).`;
  }

  const { data: claims } = await admin.from("claims").select("id").eq("user_id", userId);
  const ids = (claims ?? []).map((c) => c.id);
  if (!ids.length) return null;
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .in("claim_id", ids)
    .gte("created_at", since);
  if ((count ?? 0) >= MAX_CALLS_PER_USER_PER_DAY) return "Daily AI limit reached. Try again tomorrow.";
  return null;
}
