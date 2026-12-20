// Splits PDF page texts into pieces small enough for one AI call. Pure, so it can be unit tested.
// Split page texts into chunks that fit the AI call, never cutting a page in the middle unless one page is huge.
export function chunkPages(pages: string[], CHUNK_CHARS: number): string[] {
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

