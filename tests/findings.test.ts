import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFindings, type Item } from "../lib/pipeline/findings.ts";

const item = (o: Partial<Item>): Item => ({
  id: "x", source: "carrier", code: null, description: "d", quantity: null, unit: null, unit_price: null, total: null, ...o,
});
const C = "claim";

test("item the carrier lacks becomes 'missing' valued from the contractor total", () => {
  const f = buildFindings(C, [], [item({ source: "contractor", description: "Ice shield", quantity: 10, unit: "SQ", unit_price: 80 })]);
  assert.equal(f.length, 1);
  assert.equal(f[0].kind, "missing");
  assert.equal(f[0].est_value, 800);
  assert.equal(f[0].value_source, "contractor_estimate");
});

test("missing item with no price is 'needs_pricing' and has no value", () => {
  const f = buildFindings(C, [], [item({ source: "contractor", description: "Permit" })]);
  assert.equal(f[0].est_value, null);
  assert.equal(f[0].value_source, "needs_pricing");
});

test("quantity shortfall is valued at the contractor price", () => {
  const f = buildFindings(C, [[item({ quantity: 30, unit: "SQ", unit_price: 300 }), item({ quantity: 25, unit: "SQ", unit_price: 250 })]], []);
  const q = f.find((x) => x.kind === "qty_gap")!;
  assert.equal(q.quantity, 5);
  assert.equal(q.est_value, 1500);
});

test("price gap is valued over the quantity the carrier already pays", () => {
  const f = buildFindings(C, [[item({ quantity: 25, unit: "SQ", unit_price: 300 }), item({ quantity: 25, unit: "SQ", unit_price: 250 })]], []);
  assert.equal(f.length, 1);
  assert.equal(f[0].kind, "price_gap");
  assert.equal(f[0].est_value, 1250);
});

test("equal items and differences inside tolerance make no finding", () => {
  const same = [item({ quantity: 100, unit: "LF", unit_price: 3 }), item({ quantity: 100, unit: "LF", unit_price: 3 })] as [Item, Item];
  const close = [item({ quantity: 100.5, unit: "LF", unit_price: 3.05 }), item({ quantity: 100, unit: "LF", unit_price: 3 })] as [Item, Item];
  assert.equal(buildFindings(C, [same, close], []).length, 0);
});

test("different units never produce a quantity or price gap", () => {
  const f = buildFindings(C, [[item({ quantity: 300, unit: "SF", unit_price: 9 }), item({ quantity: 25, unit: "SQ", unit_price: 1 })]], []);
  assert.equal(f.length, 0);
});

test("carrier paying MORE than the contractor is never a finding", () => {
  const f = buildFindings(C, [[item({ quantity: 20, unit: "SQ", unit_price: 200 }), item({ quantity: 25, unit: "SQ", unit_price: 250 })]], []);
  assert.equal(f.length, 0);
});

test("unknown quantity or price is skipped, never guessed", () => {
  const f = buildFindings(C, [[item({ quantity: null, unit_price: null }), item({ quantity: 25, unit_price: 250 })]], []);
  assert.equal(f.length, 0);
});

test("every finding has a reason", () => {
  const f = buildFindings(
    C,
    [[item({ quantity: 30, unit: "SQ", unit_price: 300 }), item({ quantity: 25, unit: "SQ", unit_price: 250 })]],
    [item({ source: "contractor", description: "Permit" })]
  );
  assert.ok(f.length >= 2 && f.every((x) => x.reason.length > 10));
});
