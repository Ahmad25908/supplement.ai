// Step 2 of the product: read the carrier + contractor PDFs and save their line items.
//   PDF (Storage) -> text (unpdf) -> AI (JSON) -> checked with zod -> line_items table
// Runs on the server with the admin client. The caller MUST already have checked that the user owns the claim.
import "server-only";
import { z } from "zod";
import { extractText, getDocumentProxy } from "unpdf";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET } from "@/lib/constants";
import { callJson } from "@/lib/ai/llm";

const CHUNK_CHARS = 12_000; // text sent to the AI per call
const MAX_CHUNKS_PER_FILE = 12; // safety cap on cost
const MIN_TEXT_CHARS = 50; // below this the PDF is probably a scan (image only)

const itemSchema = z.object({
  code: z.string().nullish(),
  description: z.string().min(1),
  quantity: z.number().nullish(),
  unit: z.string().nullish(),
  unit_price: z.number().nullish(),
  total: z.number().nullish(),
});
const answerSchema = z.object({ items: z.array(itemSchema) });

const SYSTEM = `You extract line items from roofing / property-damage estimates.
The text comes from a PDF and may be messy. Return ONLY JSON: {"items":[{"code":string|null,"description":string,"quantity":number|null,"unit":string|null,"unit_price":number|null,"total":number|null}]}.
Rules:
- One entry per billable line (material, labor, removal, etc.). Skip headers, page numbers, subtotals, tax, overhead & profit, and totals of the whole estimate.
- "code" is the item/category code if one exists (for example an Xactimate code like RFG 300S), else null.
- Copy numbers exactly as written. Never guess or calculate a missing value: use null.
- Numbers are plain numbers (no $ or commas). unit examples: SQ, LF, SF, EA.
- If this text has no line items, return {"items":[]}.`;

type Source = "carrier" | "contractor";

// Split page texts into chunks that fit the AI call, never cutting a page in the middle unless one page is huge.
function chunkPages(pages: string[]): string[] {
  const chunks: string[] = [];
  let cur = "";
  for (const page of pages) {
    const text = page.trim();
    if (!text) continue;
    if (cur && cur.length + text.length > CHUNK_CHARS) {
      chunks.push(cur);
      cur = "";
    }
    if (text.length > CHUNK_CHARS) {
      for (let i = 0; i < text.length; i += CHUNK_CHARS) chunks.push(text.slice(i, i + CHUNK_CHARS));
    } else {
      cur += (cur ? "\n\n" : "") + text;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

async function extractFile(admin: SupabaseClient, claimId: string, source: Source, path: string, name: string) {
  const { data: blob, error } = await admin.storage.from(BUCKET).download(path);
  if (error || !blob) throw new Error(`Could not read ${name} from storage: ${error?.message}`);

  const pdf = await getDocumentProxy(new Uint8Array(await blob.arrayBuffer()));
  const { text: pages } = await extractText(pdf, { mergePages: false });
  const total = pages.join("").trim().length;
  if (total < MIN_TEXT_CHARS) {
    throw new Error(`${name} has no readable text (it looks like a scan). Upload a text-based PDF.`);
  }

  const chunks = chunkPages(pages);
  if (chunks.length > MAX_CHUNKS_PER_FILE) {
    throw new Error(`${name} is too long (${chunks.length} sections, limit ${MAX_CHUNKS_PER_FILE}).`);
  }

  const items: z.infer<typeof itemSchema>[] = [];
  for (const chunk of chunks) {
    const raw = await callJson({ admin, claimId, step: `extract_${source}`, system: SYSTEM, user: chunk });
    const parsed = answerSchema.safeParse(raw);
    if (!parsed.success) throw new Error(`AI answer for ${name} had the wrong shape`);
    items.push(...parsed.data.items);
  }
  return items;
}

export async function extractClaim(admin: SupabaseClient, claimId: string) {
  const { data: files, error } = await admin
    .from("files")
    .select("id, type, storage_path, original_name")
    .eq("claim_id", claimId)
    .eq("uploaded", true)
    .in("type", ["carrier", "contractor"])
    .order("created_at");
  if (error) throw new Error(error.message);
  if (!files?.some((f) => f.type === "carrier") || !files.some((f) => f.type === "contractor")) {
    throw new Error("Need at least one uploaded carrier PDF and one contractor PDF.");
  }

  await admin.from("claims").update({ status: "processing" }).eq("id", claimId);
  await admin
    .from("pipeline_steps")
    .upsert({ claim_id: claimId, step: "extract", status: "running", output: null, error: null }, { onConflict: "claim_id,step" });

  try {
    // Extract everything first, so a failure never leaves half-replaced data.
    const rows: Record<string, unknown>[] = [];
    for (const f of files) {
      const items = await extractFile(admin, claimId, f.type as Source, f.storage_path, f.original_name);
      for (const it of items) {
        rows.push({
          claim_id: claimId,
          source: f.type,
          code: it.code ?? null,
          description: it.description,
          quantity: it.quantity ?? null,
          unit: it.unit ?? null,
          unit_price: it.unit_price ?? null,
          total: it.total ?? null,
        });
      }
    }

    // Re-running replaces the old result.
    await admin.from("line_items").delete().eq("claim_id", claimId);
    if (rows.length) {
      const { error: insErr } = await admin.from("line_items").insert(rows);
      if (insErr) throw new Error(insErr.message);
    }

    const counts = {
      carrier: rows.filter((r) => r.source === "carrier").length,
      contractor: rows.filter((r) => r.source === "contractor").length,
    };
    await admin
      .from("pipeline_steps")
      .upsert({ claim_id: claimId, step: "extract", status: "done", output: counts, error: null }, { onConflict: "claim_id,step" });
    await admin.from("claims").update({ status: "draft" }).eq("id", claimId); // analysis (Step 3) not done yet
    return counts;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await admin
      .from("pipeline_steps")
      .upsert({ claim_id: claimId, step: "extract", status: "failed", error: message }, { onConflict: "claim_id,step" });
    await admin.from("claims").update({ status: "failed" }).eq("id", claimId);
    throw e;
  }
}
