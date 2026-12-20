import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkPages } from "../lib/pipeline/chunk.ts";

test("small pages are grouped into one chunk", () => {
  assert.deepEqual(chunkPages(["a", "b", "c"], 100), ["a\n\nb\n\nc"]);
});

test("a new chunk starts when the next page would not fit", () => {
  const out = chunkPages(["x".repeat(60), "y".repeat(60)], 100);
  assert.equal(out.length, 2);
});

test("blank pages are skipped", () => {
  assert.deepEqual(chunkPages(["", "  ", "a"], 100), ["a"]);
});

test("one huge page is cut and no text is lost", () => {
  const text = "z".repeat(250);
  const out = chunkPages([text], 100);
  assert.equal(out.length, 3);
  assert.equal(out.join(""), text);
});
