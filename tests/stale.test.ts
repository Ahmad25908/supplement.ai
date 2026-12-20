import { test } from "node:test";
import assert from "node:assert/strict";
import { STALE_AFTER_MS, hasLiveRun, isStale } from "../lib/pipeline/stale.ts";

const now = Date.parse("2026-12-20T12:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();

test("a run that just started is not stale", () => {
  assert.equal(isStale(ago(10_000), now), false);
});

test("a run older than the limit is stale", () => {
  assert.equal(isStale(ago(STALE_AFTER_MS + 1), now), true);
});

test("the limit is longer than the longest request (300 s)", () => {
  assert.ok(STALE_AFTER_MS > 300_000);
});

test("a bad timestamp never blocks", () => {
  assert.equal(isStale("not a date", now), true);
});

test("only a recent 'running' step blocks a new run", () => {
  assert.equal(hasLiveRun([{ status: "running", created_at: ago(60_000) }], now), true);
  assert.equal(hasLiveRun([{ status: "running", created_at: ago(STALE_AFTER_MS * 2) }], now), false);
  assert.equal(hasLiveRun([{ status: "done", created_at: ago(1_000) }, { status: "failed", created_at: ago(1_000) }], now), false);
  assert.equal(hasLiveRun([], now), false);
});
