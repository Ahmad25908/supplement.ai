// Temporary home page. The real landing page is built in Step 5.
import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-4xl font-bold">SupplementAI</h1>
      <p className="text-slate-600">Find what the insurance estimate missed, in minutes.</p>
      <div className="flex gap-3">
        <Link href="/signup" className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700">
          Sign up
        </Link>
        <Link href="/login" className="rounded-lg border border-slate-300 px-5 py-2.5 font-medium hover:bg-white">
          Log in
        </Link>
      </div>
    </main>
  );
}
