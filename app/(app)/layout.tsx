// Layout for all logged-in pages (the folder name "(app)" is a route group: it does NOT appear in the URL).
// proxy.ts already redirects guests, but we double-check here so pages can trust `user` exists.
import { redirect } from "next/navigation";
import Nav from "@/components/Nav";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <>
      <Nav email={user.email ?? ""} />
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6">{children}</main>
    </>
  );
}
