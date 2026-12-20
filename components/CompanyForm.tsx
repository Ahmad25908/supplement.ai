"use client";
// Company name + signature, used in the letter. Saved from the browser under RLS (own row only).
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { BUCKET } from "@/lib/constants";

const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg" };
const MAX_LOGO = 2 * 1024 * 1024;

type Props = { userId: string; name: string; signature: string; logoPath: string | null; logoUrl: string | null };

export default function CompanyForm({ userId, name: n0, signature: s0, logoPath: lp0, logoUrl: lu0 }: Props) {
  const [logoPath, setLogoPath] = useState(lp0);
  const [logoUrl, setLogoUrl] = useState(lu0);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoMsg, setLogoMsg] = useState<{ ok: boolean; text: string } | null>(null);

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

  // Logo goes to the same private bucket, inside the user's own folder (storage RLS checks the first folder = user id).
  async function onLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const ext = LOGO_TYPES[file.type];
    if (!ext) return setLogoMsg({ ok: false, text: "Logo must be a PNG or JPG." });
    if (file.size > MAX_LOGO) return setLogoMsg({ ok: false, text: "Logo must be under 2 MB." });
    setLogoBusy(true);
    setLogoMsg(null);
    const supabase = createClient();
    const path = `${userId}/logo/${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    if (up.error) { setLogoBusy(false); return setLogoMsg({ ok: false, text: up.error.message }); }
    const save = await supabase.from("companies").upsert({ user_id: userId, logo_path: path, updated_at: new Date().toISOString() });
    if (save.error) {
      await supabase.storage.from(BUCKET).remove([path]);
      setLogoBusy(false);
      return setLogoMsg({ ok: false, text: save.error.message });
    }
    if (logoPath) await supabase.storage.from(BUCKET).remove([logoPath]); // tidy up the old one
    const signed = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
    setLogoPath(path);
    setLogoUrl(signed.data?.signedUrl ?? null);
    setLogoBusy(false);
    setLogoMsg({ ok: true, text: "Logo saved" });
  }

  async function removeLogo() {
    if (!logoPath) return;
    setLogoBusy(true);
    const supabase = createClient();
    const save = await supabase.from("companies").update({ logo_path: null }).eq("user_id", userId);
    if (save.error) { setLogoBusy(false); return setLogoMsg({ ok: false, text: save.error.message }); }
    await supabase.storage.from(BUCKET).remove([logoPath]);
    setLogoPath(null);
    setLogoUrl(null);
    setLogoBusy(false);
    setLogoMsg({ ok: true, text: "Logo removed" });
  }

  const input = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2";
  return (
    <div className="max-w-lg space-y-4">
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-sm font-medium">Logo (PNG or JPG, under 2 MB, shown at the top of the PDF letter)</p>
      {logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="Company logo" className="mt-3 max-h-16 max-w-48 object-contain" />
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input type="file" accept="image/png,image/jpeg" disabled={logoBusy} onChange={onLogo} className="text-sm" />
        {logoPath && <button type="button" onClick={removeLogo} disabled={logoBusy} className="text-sm text-red-600 hover:underline">Remove</button>}
        {logoMsg && <span className={`text-sm ${logoMsg.ok ? "text-green-700" : "text-red-600"}`}>{logoMsg.text}</span>}
      </div>
    </div>
    <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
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
    </div>
  );
}
