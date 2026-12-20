// Landing page (Step 5). Public. Logged-in visitors see "Go to dashboard" instead of sign-up buttons.
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const STEPS = [
  { n: "1", title: "Upload", text: "Add the carrier's estimate and your own estimate as PDFs. Photos and measurement reports are stored with the claim." },
  { n: "2", title: "We read both", text: "Every line item is pulled out of both PDFs: code, description, quantity, unit and price." },
  { n: "3", title: "See what's missing", text: "Items the carrier left out, quantities that fall short, and prices that are lower than yours, each with a plain-language reason." },
  { n: "4", title: "Send the letter", text: "A supplement letter is drafted for you with your company name and signature. You edit it, review it, and send it." },
];

const POINTS = [
  { title: "Numbers come from code, not guesses", text: "Gaps and dollar amounts are calculated from the line items in your PDFs. The AI only matches similar items and writes the opening and closing of the letter." },
  { title: "Every finding explains itself", text: "You see why an item was flagged and which price the estimate is based on, so you can check it against the PDFs." },
  { title: "You stay in control", text: "Nothing is sent for you. The letter is a draft you edit and mark as reviewed before you copy or download it." },
  { title: "Your files stay private", text: "Files sit in a private bucket and each account can only see its own claims." },
];

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const primary = "rounded-lg bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800";
  const secondary = "rounded-lg border border-slate-300 bg-white px-5 py-2.5 font-medium hover:bg-slate-50";

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <span className="text-lg font-bold text-blue-700">SupplementAI</span>
          <nav className="flex items-center gap-3 text-sm">
            {user ? (
              <Link href="/dashboard" className="font-medium text-blue-700 hover:underline">Dashboard</Link>
            ) : (
              <>
                <Link href="/login" className="hover:underline">Log in</Link>
                <Link href="/signup" className="rounded-lg bg-blue-700 px-3 py-1.5 font-medium text-white hover:bg-blue-800">Sign up</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:py-24">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Find what the insurance estimate missed.</h1>
          <p className="mt-5 text-lg text-slate-600">
            Upload the carrier&apos;s estimate and yours. SupplementAI lines them up, lists the gaps, and drafts the supplement letter, in minutes instead of hours.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {user ? (
              <Link href="/dashboard" className={primary}>Go to dashboard</Link>
            ) : (
              <>
                <Link href="/signup" className={primary}>Start your first claim</Link>
                <Link href="/login" className={secondary}>Log in</Link>
              </>
            )}
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-5xl px-4 py-14">
            <h2 className="text-center text-2xl font-bold">How it works</h2>
            <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s) => (
                <li key={s.n} className="rounded-xl border border-slate-200 p-5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700">{s.n}</span>
                  <h3 className="mt-3 font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14">
          <h2 className="text-center text-2xl font-bold">Built to be checked</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            {POINTS.map((p) => (
              <div key={p.title}>
                <h3 className="font-semibold">{p.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{p.text}</p>
              </div>
            ))}
          </div>
          {!user && (
            <div className="mt-10 text-center">
              <Link href="/signup" className={primary}>Create an account</Link>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        Dollar values are estimates to support a conversation with the carrier, not a guarantee of payment. Always review the letter before sending.
      </footer>
    </>
  );
}
