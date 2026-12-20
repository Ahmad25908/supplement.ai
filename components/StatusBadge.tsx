import type { ClaimStatus } from "@/lib/constants";

const STYLES: Record<ClaimStatus, string> = {
  draft: "bg-slate-100 text-slate-700",
  processing: "bg-amber-100 text-amber-800",
  ready: "bg-green-100 text-green-800",
  sent: "bg-blue-100 text-blue-800",
  failed: "bg-red-100 text-red-800",
};

export default function StatusBadge({ status }: { status: ClaimStatus }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STYLES[status]}`}>{status}</span>;
}
