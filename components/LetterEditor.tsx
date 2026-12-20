"use client";
// Letter box on the claim page: generate, edit, save, mark reviewed, copy / download / mark sent.
// Edits are saved straight to Supabase from the browser (RLS lets the owner write their own letter).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Props = { claimId: string; initialBody: string | null; initialReviewed: boolean; sent: boolean };

export default function LetterEditor({ claimId, initialBody, initialReviewed, sent }: Props) {
  const router = useRouter();
  const [body, setBody] = useState(initialBody ?? "");
  const [saved, setSaved] = useState(initialBody ?? "");
  const [reviewed, setReviewed] = useState(initialReviewed);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = body !== saved;
  const exists = initialBody !== null;

  const say = (ok: boolean, text: string) => setMsg({ ok, text });

  async function generate() {
    if (exists && !confirm("This replaces the current letter, including your edits. Continue?")) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/claims/${claimId}/letter`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return say(false, data.error ?? "Letter failed");
    router.refresh(); // server re-reads the new letter; remount below picks it up
  }

  async function save(nextReviewed = reviewed) {
    setBusy(true);
    const { error } = await createClient()
      .from("letters")
      .update({ body, reviewed: nextReviewed, updated_at: new Date().toISOString() })
      .eq("claim_id", claimId);
    setBusy(false);
    if (error) return say(false, error.message);
    setSaved(body);
    setReviewed(nextReviewed);
    say(true, "Saved");
    router.refresh();
  }

  async function markSent() {
    if (dirty) return say(false, "Save your edits first.");
    if (!confirm("Mark this claim as sent? (This only updates the status here; it does not email anything.)")) return;
    setBusy(true);
    const { error } = await createClient().from("claims").update({ status: "sent" }).eq("id", claimId);
    setBusy(false);
    if (error) return say(false, error.message);
    router.refresh();
  }

  async function copy() {
    await navigator.clipboard.writeText(body);
    say(true, "Copied");
  }

  function download() {
    const url = URL.createObjectURL(new Blob([body], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "supplement-letter.txt" });
    a.click();
    URL.revokeObjectURL(url);
  }

  const btn = "rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50";
  return (
    <div className="space-y-3">
      <button onClick={generate} disabled={busy}
        className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60">
        {busy ? "Working…" : exists ? "Regenerate letter" : "Write letter"}
      </button>

      {exists && (
        <>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={22}
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-sm" />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={reviewed} disabled={busy || dirty}
              onChange={(e) => save(e.target.checked)} />
            I have read this letter and checked the items against the estimates
            {dirty && <span className="text-slate-500">(save first)</span>}
          </label>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => save()} disabled={busy || !dirty} className={btn}>Save edits</button>
            <button onClick={copy} className={btn}>Copy</button>
            <button onClick={download} className={btn}>Download .txt</button>
            <a href={`/api/claims/${claimId}/letter/pdf`} aria-disabled={dirty}
              className={`${btn} ${dirty ? "pointer-events-none opacity-50" : ""}`}
              title={dirty ? "Save your edits first: the PDF uses the saved letter" : undefined}>Download PDF</a>
            <button onClick={markSent} disabled={busy || !reviewed || sent} className={btn}>
              {sent ? "Marked as sent" : "Mark as sent"}
            </button>
          </div>
        </>
      )}
      {msg && <p className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>}
    </div>
  );
}
