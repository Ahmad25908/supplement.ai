"use client";
// Button on the claim page: calls the extract API, then refreshes the server-rendered page.
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ExtractButton({ claimId, hasItems }: { claimId: string; hasItems: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/claims/${claimId}/extract`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Extraction failed");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Extraction failed");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        onClick={run}
        disabled={busy}
        className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {busy ? "Reading PDFs… (can take a minute)" : hasItems ? "Re-read PDFs" : "Read PDFs"}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
