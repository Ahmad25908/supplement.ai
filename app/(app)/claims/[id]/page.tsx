// Claim page. Step 1: uploaded files. Step 2: "Read PDFs" button + extracted line items.
// Step 6: "Check photos" adds checklist findings from photos. Step 3: "Compare estimates" button + findings table. Step 4: letter editor.
import Link from "next/link";
import { notFound } from "next/navigation";
import StatusBadge from "@/components/StatusBadge";
import { isStale } from "@/lib/pipeline/stale";
import ExtractButton from "@/components/ExtractButton";
import AnalyzeButton from "@/components/AnalyzeButton";
import PhotosButton from "@/components/PhotosButton";
import LetterEditor from "@/components/LetterEditor";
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
    .select("status, error, created_at")
    .eq("claim_id", id)
    .eq("step", "extract")
    .maybeSingle();

  const { data: findings } = await supabase
    .from("findings")
    .select("id, kind, item, code, quantity, unit, est_value, value_source, reason, from_checklist")
    .eq("claim_id", id)
    .order("est_value", { ascending: false, nullsFirst: false });
  const { data: analyzeStep } = await supabase
    .from("pipeline_steps")
    .select("status, error, created_at")
    .eq("claim_id", id)
    .eq("step", "analyze")
    .maybeSingle();
  const { data: letter } = await supabase.from("letters").select("body, reviewed, updated_at").eq("claim_id", id).maybeSingle();
  const { data: photosStep } = await supabase
    .from("pipeline_steps")
    .select("status, error, output, created_at")
    .eq("claim_id", id)
    .eq("step", "photos")
    .maybeSingle();
  const photoCount = files?.filter((f) => f.type === "photo" && f.uploaded).length ?? 0;
  // A step left on "running" long after any request could last was killed mid-way (timeout/crash).
  const stuck = [step, analyzeStep, photosStep].some((st) => st?.status === "running" && isStale(st.created_at));
  const KIND_LABEL = { missing: "Missing", qty_gap: "Quantity gap", price_gap: "Price gap" } as const;
  const SOURCE_LABEL = { contractor_estimate: "contractor price", carrier_estimate: "carrier price", needs_pricing: "needs pricing" } as const;
  const estTotal = findings?.reduce((sum, f) => sum + (f.est_value == null ? 0 : Number(f.est_value)), 0) ?? 0;
  const hasBoth = !!items?.some((i) => i.source === "carrier") && !!items?.some((i) => i.source === "contractor");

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
      {stuck && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          The last run stopped before finishing (probably a timeout). Press the button again to retry.
        </p>
      )}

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

      {hasBoth && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Findings</h2>
          {analyzeStep?.status === "failed" && (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Last attempt failed: {analyzeStep.error}</p>
          )}
          <AnalyzeButton claimId={id} hasItems={analyzeStep?.status === "done"} />
          {analyzeStep?.status === "done" && photoCount > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-sm text-slate-600">
                {photoCount} photo{photoCount === 1 ? "" : "s"} uploaded. The AI checks them for commonly missed items (drip edge, flashing, ice &amp; water shield and so on)
                and flags only those the carrier estimate does not list. These have no dollar value until you price them.
              </p>
              {photosStep?.status === "failed" && (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Last photo check failed: {photosStep.error}</p>
              )}
              <PhotosButton claimId={id} hasItems={photosStep?.status === "done"} />
              {photosStep?.status === "done" && (
                <p className="text-xs text-slate-500">
                  Checked {String((photosStep.output as { photos?: number })?.photos ?? photoCount)} photos: {String((photosStep.output as { flagged?: number })?.flagged ?? 0)} flagged,{" "}
                  {String((photosStep.output as { already_covered?: number })?.already_covered ?? 0)} already covered by the carrier.
                </p>
              )}
            </div>
          )}
          {analyzeStep?.status === "done" && !findings?.length && (
            <p className="text-sm text-slate-600">No gaps found: the carrier estimate covers everything the contractor listed.</p>
          )}
          {!!findings?.length && (
            <>
              <p className="text-sm">
                {findings.length} findings, estimated total <strong>{money(estTotal)}</strong>{" "}
                <span className="text-slate-500">(estimates only, items that need pricing are not counted)</span>
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-slate-500">
                    <tr><th className="py-1 pr-3">Type</th><th className="pr-3">Item</th><th className="pr-3">Qty</th><th className="pr-3">Est. value</th><th>Why</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 align-top">
                    {findings.map((f) => (
                      <tr key={f.id}>
                        <td className="py-1 pr-3 whitespace-nowrap">
                          {KIND_LABEL[f.kind as keyof typeof KIND_LABEL]}
                          {f.from_checklist && <div className="text-xs text-amber-700">from photo</div>}
                        </td>
                        <td className="pr-3">{f.code ? <span className="text-slate-500">[{f.code}] </span> : null}{f.item}</td>
                        <td className="pr-3 whitespace-nowrap">{f.quantity ?? "–"} {f.unit ?? ""}</td>
                        <td className="pr-3 whitespace-nowrap">
                          {money(f.est_value)}
                          <div className="text-xs text-slate-500">{SOURCE_LABEL[f.value_source as keyof typeof SOURCE_LABEL]}</div>
                        </td>
                        <td className="text-slate-700">{f.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {analyzeStep?.status === "done" && !!findings?.length && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Supplement letter</h2>
          <p className="text-sm text-slate-600">
            The AI writes only the opening and closing. The items and amounts come straight from the findings above.
            Your company name and signature come from <Link href="/settings" className="text-blue-700 hover:underline">Settings</Link>.
          </p>
          <LetterEditor
            key={letter?.updated_at ?? "none"}
            claimId={id}
            initialBody={letter?.body ?? null}
            initialReviewed={letter?.reviewed ?? false}
            sent={claim.status === "sent"}
          />
        </section>
      )}
    </div>
  );
}
