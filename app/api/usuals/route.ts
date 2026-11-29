import { NextRequest } from "next/server";
import { db, bad, safe } from "@/lib/db";
import { getSettings } from "@/lib/data";
import { Item, totalsOf } from "@/lib/parse";

export const GET = safe(async function GET() {
  const { data, error } = await db().from("usuals").select("*").order("times_logged", { ascending: false });
  if (error) return bad(error.message, 500);
  return Response.json(data);
});

// Body: {name, items} to save a usual, or {dismissSignature} to never suggest that meal again.
export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (b?.dismissSignature) {
    const s = await getSettings();
    const list = Array.from(new Set([...s.dismissed_usual_signatures, String(b.dismissSignature)]));
    const { error } = await db().from("settings").update({ dismissed_usual_signatures: list }).eq("id", 1);
    if (error) return bad(error.message, 500);
    return Response.json({ ok: true });
  }
  if (!b?.name || !Array.isArray(b.items) || !b.items.length) return bad("missing name or items");
  const items = b.items as Item[];
  const { data, error } = await db()
    .from("usuals")
    .insert({ name: String(b.name).trim(), items, totals: totalsOf(items) })
    .select()
    .single();
  if (error) return bad(error.code === "23505" ? "you already have a usual with that name" : error.message, 400);
  return Response.json(data);
});

export const PATCH = safe(async function PATCH(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b?.id || !b?.name) return bad("missing id or name");
  const { error } = await db().from("usuals").update({ name: String(b.name).trim() }).eq("id", b.id);
  if (error) return bad(error.message, 400);
  return Response.json({ ok: true });
});

export const DELETE = safe(async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return bad("missing id");
  const { error } = await db().from("usuals").delete().eq("id", id);
  if (error) return bad(error.message, 500);
  return Response.json({ ok: true });
});
