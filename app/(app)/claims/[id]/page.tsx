// Claim page. Step 1: uploaded files. Step 2: "Read PDFs" button + extracted line items.
// Step 3 adds the missing-items table; Step 4 adds the letter.
import Link from "next/link";
import { notFound } from "next/navigation";
import StatusBadge from "@/components/StatusBadge";
import ExtractButton from "@/components/ExtractButton";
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

  const { data: items } = await supabase
    .from("line_items")
    .select("id, source, code, description, quantity, unit, unit_price, total")
    .eq("claim_id", id)
    .order("created_at");
  const { data: step } = await supabase
    .from("pipeline_steps")
    .select("status, error")
    .eq("claim_id", id)
    .eq("step", "extract")
    .maybeSingle();

  const money = (n: number | null) => (n == null ? "–" : `$${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  const groups = [
    { key: "carrier", title: "Carrier estimate" },
    { key: "contractor", title: "Contractor estimate" },
  ] as const;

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

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Line items</h2>
        {step?.status === "failed" && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Last attempt failed: {step.error}</p>
        )}
        <ExtractButton claimId={id} hasItems={!!items?.length} />
        {groups.map((g) => {
          const rows = items?.filter((i) => i.source === g.key) ?? [];
          if (!rows.length) return null;
          return (
            <div key={g.key} className="overflow-x-auto">
              <h3 className="mb-1 mt-3 text-sm font-semibold">{g.title} ({rows.length})</h3>
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr><th className="py-1 pr-3">Code</th><th className="pr-3">Description</th><th className="pr-3">Qty</th><th className="pr-3">Unit</th><th className="pr-3">Unit price</th><th>Total</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-1 pr-3 whitespace-nowrap">{r.code ?? "–"}</td>
                      <td className="pr-3">{r.description}</td>
                      <td className="pr-3">{r.quantity ?? "–"}</td>
                      <td className="pr-3">{r.unit ?? "–"}</td>
                      <td className="pr-3">{money(r.unit_price)}</td>
                      <td>{money(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </section>

      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
        Next steps: comparing the two estimates (Step 3) and the supplement letter (Step 4).
      </p>
    </div>
  );
}
