// Turns the letter text (+ optional logo) into a PDF. Pure function: bytes in, bytes out, so it can be unit tested.
// pdf-lib's built-in Helvetica only knows Latin-1 characters, so anything else is replaced with "?" instead of crashing.
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

const PAGE = { w: 612, h: 792, margin: 64 }; // US Letter
const SIZE = 11;
const LEAD = 16;

function safe(font: PDFFont, text: string) {
  let out = "";
  for (const ch of text.replace(/\t/g, "  ")) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += "?";
    }
  }
  return out;
}

// Word-wrap one paragraph line to the printable width. Words longer than a line are cut.
function wrap(font: PDFFont, text: string, maxW: number): string[] {
  const indent = text.match(/^\s*/)![0];
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let cur = "";
  const fits = (s: string) => font.widthOfTextAtSize(indent + s, SIZE) <= maxW;
  for (let w of words) {
    while (!fits(w)) {
      let cut = w.length - 1;
      while (cut > 1 && !fits(w.slice(0, cut))) cut--;
      if (cur) { lines.push(indent + cur); cur = ""; }
      lines.push(indent + w.slice(0, cut));
      w = w.slice(cut);
    }
    const next = cur ? `${cur} ${w}` : w;
    if (fits(next)) cur = next;
    else { lines.push(indent + cur); cur = w; }
  }
  if (cur) lines.push(indent + cur);
  return lines;
}

export async function letterToPdf(body: string, logo?: { bytes: Uint8Array; mime: "image/png" | "image/jpeg" }): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const maxW = PAGE.w - PAGE.margin * 2;

  let page = pdf.addPage([PAGE.w, PAGE.h]);
  let y = PAGE.h - PAGE.margin;

  if (logo) {
    try {
      const img = logo.mime === "image/png" ? await pdf.embedPng(logo.bytes) : await pdf.embedJpg(logo.bytes);
      const scale = Math.min(160 / img.width, 60 / img.height, 1);
      const w = img.width * scale, h = img.height * scale;
      page.drawImage(img, { x: PAGE.margin, y: y - h, width: w, height: h });
      y -= h + 20;
    } catch {
      // A broken logo must never stop the letter from downloading.
    }
  }

  for (const raw of body.replace(/\r/g, "").split("\n")) {
    for (const line of wrap(font, safe(font, raw), maxW)) {
      if (y < PAGE.margin) {
        page = pdf.addPage([PAGE.w, PAGE.h]);
        y = PAGE.h - PAGE.margin;
      }
      if (line) page.drawText(line, { x: PAGE.margin, y, size: SIZE, font, color: rgb(0.1, 0.1, 0.1) });
      y -= LEAD;
    }
  }
  return pdf.save();
}
