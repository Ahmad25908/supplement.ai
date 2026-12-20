// Claim page. In Step 1 it only shows the uploaded files (placeholder).
// Step 3 adds the side-by-side line items and the missing-items table; Step 4 adds the letter.
import Link from "next/link";
import { notFound } from "next/navigation";
import StatusBadge from "@/components/StatusBadge";
import { createClient } from "@/lib/supabase/server";
import type { ClaimStatus } from "@/lib/constants";

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  // RLS: if this claim is not mine, the query returns nothing -> 404.
  const { data: claim } = await supabase.from("claims").select("id, address, status, created_at").eq("id", id).maybeSingle();
  if (!claim) notFound();

  const { data: files } = await supabase
    .from("files")
    .select("id, type, original_name, size_bytes, uploaded")
    .eq("claim_id", id)
    .order("created_at");

  return (
    <div className="space-y-6">
      <Link href="/dashboard" className="text-sm text-blue-700 hover:underline">← All claims</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{claim.address}</h1>
        <StatusBadge status={claim.status as ClaimStatus} />
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 font-semibold">Uploaded files</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {files?.map((f) => (
            <li key={f.id} className="flex items-center justify-between py-2">
              <span><span className="mr-2 rounded bg-slate-100 px-2 py-0.5 text-xs">{f.type}</span>{f.original_name}</span>
              <span className={f.uploaded ? "text-green-700" : "text-red-600"}>
                {f.uploaded ? `${(Number(f.size_bytes) / 1024).toFixed(0)} KB ✓` : "not uploaded"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
        Analysis is coming in the next steps. For now this page just confirms your files were saved.
      </p>
    </div>
  );
}
