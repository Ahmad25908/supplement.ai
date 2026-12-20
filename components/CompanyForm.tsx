"use client";
// Company name + signature, used in the letter. Saved from the browser under RLS (own row only).
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function CompanyForm({ userId, name: n0, signature: s0 }: { userId: string; name: string; signature: string }) {
  const [name, setName] = useState(n0);
  const [signature, setSignature] = useState(s0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await createClient()
      .from("companies")
      .upsert({ user_id: userId, name: name.trim(), signature: signature.trim(), updated_at: new Date().toISOString() });
    setBusy(false);
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: "Saved" });
  }

  const input = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2";
  return (
    <form onSubmit={onSubmit} className="max-w-lg space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <label className="block text-sm font-medium">Company name
        <input value={name} maxLength={150} onChange={(e) => setName(e.target.value)} className={input} />
      </label>
      <label className="block text-sm font-medium">Letter signature
        <textarea value={signature} rows={4} maxLength={600} onChange={(e) => setSignature(e.target.value)}
          placeholder={"Jane Smith\nOwner, Smith Roofing\n555-123-4567"} className={input} />
      </label>
      <button disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60">
        {busy ? "Saving…" : "Save"}
      </button>
      {msg && <span className={`ml-3 text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</span>}
    </form>
  );
}
