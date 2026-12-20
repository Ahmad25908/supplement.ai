// POST /auth/signout: ends the session and returns to the home page.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // 303 makes the browser follow the redirect with GET.
  return NextResponse.redirect(new URL("/", request.url), 303);
}
