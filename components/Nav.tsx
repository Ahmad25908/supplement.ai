// Top bar for logged-in pages: logo, links, and a Log out button.
import Link from "next/link";

export default function Nav({ email }: { email: string }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/dashboard" className="text-lg font-bold text-blue-700">SupplementAI</Link>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/settings" className="hover:underline">Settings</Link>
          <span className="hidden text-slate-500 sm:inline">{email}</span>
          {/* A <form> POST so logging out is a real request, not just a link */}
          <form action="/auth/signout" method="post">
            <button className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50">Log out</button>
          </form>
        </div>
      </div>
    </header>
  );
}
