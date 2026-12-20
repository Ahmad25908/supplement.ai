// GET /api/claims/:id/letter/pdf -> the SAVED letter as a PDF (with the company logo if there is one).
// Everything is read with the USER client, so RLS guarantees it is the user's own letter and logo.
import { z } from "zod";
import { getAuthed, unauthorized } from "@/lib/api";
import { BUCKET } from "@/lib/constants";
import { letterToPdf } from "@/lib/letter-pdf";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getAuthed();
  if (!user) return unauthorized();

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Bad claim id" }, { status: 400 });

  const { data: letter } = await supabase.from("letters").select("body").eq("claim_id", id).maybeSingle();
  if (!letter?.body) return Response.json({ error: "No letter yet" }, { status: 404 });

  let logo: { bytes: Uint8Array; mime: "image/png" | "image/jpeg" } | undefined;
  const { data: company } = await supabase.from("companies").select("logo_path").eq("user_id", user.id).maybeSingle();
  if (company?.logo_path) {
    const { data: blob } = await supabase.storage.from(BUCKET).download(company.logo_path);
    if (blob && (blob.type === "image/png" || blob.type === "image/jpeg")) {
      logo = { bytes: new Uint8Array(await blob.arrayBuffer()), mime: blob.type };
    }
  }

  const pdf = await letterToPdf(letter.body, logo);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="supplement-letter.pdf"',
      "Cache-Control": "private, no-store",
    },
  });
}
