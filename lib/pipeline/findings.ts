// Pure comparison math for Step 3 (no AI, no database), kept separate so it can be unit tested.
export type Item = {
  id: string;
  source: "carrier" | "contractor";
  code: string | null;
  description: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  total: number | null;
};

const QTY_TOLERANCE = 0.01; // 1%
const PRICE_TOLERANCE = 0.02; // 2%

export const norm = (s: string | null) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const num = (n: number | null) => (n == null ? null : Number(n));
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

export type Finding = {
  claim_id: string;
  kind: "missing" | "qty_gap" | "price_gap";
  item: string;
  code: string | null;
  quantity: number | null;
  unit: string | null;
  est_value: number | null;
  value_source: "contractor_estimate" | "carrier_estimate" | "needs_pricing";
  reason: string;
  from_checklist: boolean;
};

export function buildFindings(claimId: string, pairs: [Item, Item][], missing: Item[]): Finding[] {
  const out: Finding[] = [];

  for (const c of missing) {
    const qty = num(c.quantity);
    const up = num(c.unit_price);
    const tot = num(c.total) ?? (qty != null && up != null ? qty * up : null);
    out.push({
      claim_id: claimId,
      kind: "missing",
      item: c.description,
      code: c.code,
      quantity: qty,
      unit: c.unit,
      est_value: tot != null ? round2(tot) : null,
      value_source: tot != null ? "contractor_estimate" : "needs_pricing",
      reason: `The contractor lists this item${tot != null ? ` (${usd(tot)})` : ""} but nothing matching it appears in the carrier estimate.`,
      from_checklist: false,
    });
  }

  for (const [c, k] of pairs) {
    const cq = num(c.quantity), kq = num(k.quantity);
    const cp = num(c.unit_price), kp = num(k.unit_price);
    const sameUnit = !c.unit || !k.unit || norm(c.unit) === norm(k.unit);

    if (cq != null && kq != null && sameUnit && cq > kq * (1 + QTY_TOLERANCE)) {
      const diff = cq - kq;
      const price = cp ?? kp;
      out.push({
        claim_id: claimId,
        kind: "qty_gap",
        item: c.description,
        code: c.code ?? k.code,
        quantity: round2(diff),
        unit: c.unit ?? k.unit,
        est_value: price != null ? round2(diff * price) : null,
        value_source: cp != null ? "contractor_estimate" : kp != null ? "carrier_estimate" : "needs_pricing",
        reason: `Contractor measured ${cq} ${c.unit ?? ""} but the carrier paid for ${kq} ${k.unit ?? ""}: ${round2(diff)} short${price != null ? `, at ${usd(price)} per unit (${cp != null ? "contractor" : "carrier"} price)` : ""}.`,
        from_checklist: false,
      });
    }

    if (kq != null && cp != null && kp != null && sameUnit && cp > kp * (1 + PRICE_TOLERANCE)) {
      out.push({
        claim_id: claimId,
        kind: "price_gap",
        item: c.description,
        code: c.code ?? k.code,
        quantity: kq,
        unit: k.unit ?? c.unit,
        est_value: round2(kq * (cp - kp)),
        value_source: "contractor_estimate",
        reason: `Contractor price ${usd(cp)} vs carrier price ${usd(kp)} per unit, over the ${kq} units the carrier already pays for.`,
        from_checklist: false,
      });
    }
  }
  return out;
}

