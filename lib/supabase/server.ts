// Supabase client for the SERVER (pages, route handlers).
// It reads the login session from cookies, so every query runs "as the logged-in user"
// and Row Level Security applies.
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "./env";

export async function createClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseEnv();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component (cookies are read-only there). Safe to ignore:
          // proxy.ts refreshes the session cookie on every request.
        }
      },
    },
  });
}
