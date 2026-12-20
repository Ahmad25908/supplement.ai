"use client";
// The "New claim" form. Flow when you press the button:
//   1. POST /api/claims            -> creates the claim, returns its id
//   2. POST /api/upload            -> server validates and returns a signed upload token per file
//   3. browser -> Supabase Storage -> uploads each file directly using its token
//   4. PATCH /api/upload           -> marks the files as uploaded
//   5. go to /claims/<id>
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ALLOWED_MIME, BUCKET, MAX_FILE_BYTES, MAX_PHOTOS, type FileType } from "@/lib/constants";

type Picked = { type: FileType; file: File };

async function api(method: string, url: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json;
}

export default function UploadForm() {
  const router = useRouter();
  const [address, setAddress] = useState("");
  const [carrier, setCarrier] = useState<File | null>(null);
  const [contractor, setContractor] = useState<File | null>(null);
  const [measurement, setMeasurement] = useState<File | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!carrier || !contractor) return setError("Carrier estimate and contractor estimate PDFs are required.");

    const picked: Picked[] = [
      { type: "carrier", file: carrier },
      { type: "contractor", file: contractor },
      ...(measurement ? [{ type: "measurement" as const, file: measurement }] : []),
      ...photos.map((file) => ({ type: "photo" as const, file })),
    ];
    for (const { type, file } of picked) {
      if (!ALLOWED_MIME[type].includes(file.type)) return setError(`"${file.name}" is not an allowed file type for ${type}.`);
      if (file.size > MAX_FILE_BYTES) return setError(`"${file.name}" is bigger than 25 MB.`);
    }

    setBusy(true);
    try {
      setProgress("Creating claim…");
      const { id: claimId } = await api("POST", "/api/claims", { address });

      setProgress("Preparing upload…");
      const { uploads } = await api("POST", "/api/upload", {
        claimId,
        files: picked.map(({ type, file }) => ({ type, name: file.name, size: file.size, contentType: file.type })),
      });

      const supabase = createClient();
      for (let i = 0; i < uploads.length; i++) {
        setProgress(`Uploading file ${i + 1} of ${uploads.length}…`);
        const { error } = await supabase.storage.from(BUCKET).uploadToSignedUrl(uploads[i].path, uploads[i].token, picked[i].file);
        if (error) throw new Error(`Upload failed for "${picked[i].file.name}": ${error.message}`);
      }

      await api("PATCH", "/api/upload", { claimId, fileIds: uploads.map((u: { fileId: string }) => u.fileId) });
      router.push(`/claims/${claimId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
      setProgress("");
    }
  }

  const fileInput = "mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-medium hover:file:bg-slate-200";

  return (
    <form onSubmit={onSubmit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
      <label className="block text-sm font-medium">
        Property address
        <input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="123 Main St, Dallas, TX 75201"
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
      </label>

      <label className="block text-sm font-medium">
        Carrier estimate (PDF) <span className="text-red-600">*</span>
        <input type="file" accept="application/pdf" onChange={(e) => setCarrier(e.target.files?.[0] ?? null)} className={fileInput} />
      </label>

      <label className="block text-sm font-medium">
        Contractor estimate (PDF) <span className="text-red-600">*</span>
        <input type="file" accept="application/pdf" onChange={(e) => setContractor(e.target.files?.[0] ?? null)} className={fileInput} />
      </label>

      <label className="block text-sm font-medium">
        Measurement report, EagleView / Hover (PDF) <span className="text-slate-400">optional</span>
        <input type="file" accept="application/pdf" onChange={(e) => setMeasurement(e.target.files?.[0] ?? null)} className={fileInput} />
      </label>

      <label className="block text-sm font-medium">
        Photos <span className="text-slate-400">optional, up to {MAX_PHOTOS}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple
          onChange={(e) => setPhotos(Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS))} className={fileInput} />
        {photos.length > 0 && <span className="mt-1 block text-xs text-slate-500">{photos.length} photo(s) selected</span>}
      </label>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {busy && <p className="text-sm text-slate-600">{progress}</p>}

      <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50">
        {busy ? "Working…" : "Create claim & upload"}
      </button>
    </form>
  );
}
