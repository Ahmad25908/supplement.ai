// Supabase client for the BROWSER (used inside "use client" components).
// Uses the public anon key; Row Level Security in the database protects the data.
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  // process.env.NEXT_PUBLIC_* must be referenced literally so Next.js can inline them in the browser bundle.
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
