import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { letterToPdf } from "../lib/letter-pdf.ts";

const pages = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPageCount();

test("makes a valid PDF", async () => {
  const bytes = await letterToPdf("Hello\n\nWorld");
  assert.equal(Buffer.from(bytes).subarray(0, 5).toString(), "%PDF-");
  assert.equal(await pages(bytes), 1);
});

test("a long letter flows onto more pages", async () => {
  assert.ok((await pages(await letterToPdf(Array(200).fill("A line of the letter.").join("\n")))) > 1);
});

test("characters outside Latin-1 and very long words do not crash", async () => {
  const bytes = await letterToPdf(`Price ₹500 ✓ 日本語 ${"x".repeat(400)}`);
  assert.equal(await pages(bytes), 1);
});

test("a broken logo is ignored, the letter still downloads", async () => {
  const bytes = await letterToPdf("Hi", { bytes: new Uint8Array([1, 2, 3]), mime: "image/png" });
  assert.equal(await pages(bytes), 1);
});
