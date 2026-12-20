// Dashboard: lists my claims with their status. It runs on the server and reads straight from Supabase.
import Link from "next/link";
import StatusBadge from "@/components/StatusBadge";
import { createClient } from "@/lib/supabase/server";
import type { ClaimStatus } from "@/lib/constants";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: claims, error } = await supabase
    .from("claims")
    .select("id, address, status, created_at")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Your claims</h1>
        <Link href="/claims/new" className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">
          + New claim
        </Link>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Could not load claims: {error.message}</p>}

      {claims && claims.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          No claims yet. Click <b>+ New claim</b> to upload your first estimates.
        </div>
      )}

      {claims && claims.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Property address</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {claims.map((c) => (
                <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/claims/${c.id}`} className="font-medium text-blue-700 hover:underline">{c.address}</Link>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={c.status as ClaimStatus} /></td>
                  <td className="px-4 py-3 text-slate-500">{new Date(c.created_at).toLocaleDateString("en-US")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
