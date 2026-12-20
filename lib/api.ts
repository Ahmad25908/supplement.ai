// Small helper shared by all API routes: "who is calling?"
import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function getAuthed() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

export const unauthorized = () => Response.json({ error: "Not signed in" }, { status: 401 });
