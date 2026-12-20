// Supabase ADMIN client (service role key). Bypasses Row Level Security.
// SERVER ONLY. Used later by the analysis pipeline to write line_items, findings, ai_usage.
// Always check that the user owns the claim BEFORE using this client.
import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL is missing in .env.local");
  return createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
