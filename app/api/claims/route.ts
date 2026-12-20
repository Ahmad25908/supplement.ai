// GET  /api/claims  -> list my claims
// POST /api/claims  -> create a new claim {address}
import { z } from "zod";
import { getAuthed, unauthorized } from "@/lib/api";

const createSchema = z.object({ address: z.string().trim().min(5, "Address is too short").max(300) });

export async function GET() {
  const { supabase, user } = await getAuthed();
  if (!user) return unauthorized();

  // RLS guarantees we only get this user's claims.
  const { data, error } = await supabase
    .from("claims")
    .select("id, address, status, created_at")
    .order("created_at", { ascending: false });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ claims: data });
}

export async function POST(request: Request) {
  const { supabase, user } = await getAuthed();
  if (!user) return unauthorized();

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("claims")
    .insert({ user_id: user.id, address: parsed.data.address })
    .select("id")
    .single();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ id: data.id }, { status: 201 });
}
