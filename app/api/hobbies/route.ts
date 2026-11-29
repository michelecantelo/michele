import { NextRequest } from "next/server";
import { db, bad, isDate, safe } from "@/lib/db";

// GET ?from&to: active hobbies (by slot) + logs in range.
export const GET = safe(async function GET(request: NextRequest) {
  const from = request.nextUrl.searchParams.get("from");
  const to = request.nextUrl.searchParams.get("to");
  if (!isDate(from) || !isDate(to)) return bad("from and to must be YYYY-MM-DD");
  const [h, l] = await Promise.all([
    db().from("hobbies").select("*").is("archived_at", null).order("slot"),
    db().from("hobby_logs").select("*").gte("day", from).lte("day", to),
  ]);
  if (h.error) return bad(h.error.message, 500);
  if (l.error) return bad(l.error.message, 500);
  return Response.json({ hobbies: h.data, logs: l.data });
});

// POST {hobby_id, day}: toggle that hobby on that day.
export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b?.hobby_id || !isDate(b.day)) return bad("missing hobby or day");
  const { data: existing } = await db().from("hobby_logs").select("hobby_id").eq("hobby_id", b.hobby_id).eq("day", b.day).maybeSingle();
  const { error } = existing
    ? await db().from("hobby_logs").delete().eq("hobby_id", b.hobby_id).eq("day", b.day)
    : await db().from("hobby_logs").insert({ hobby_id: b.hobby_id, day: b.day });
  if (error) return bad(error.message, 500);
  return Response.json({ on: !existing });
});

// PATCH {id, name?, color?}: rename or recolor. History stays attached to the hobby.
// PATCH {id, replaceWith: name}: archive this hobby (keeps its history) and start a new one in its slot.
export const PATCH = safe(async function PATCH(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b?.id) return bad("missing id");
  if (b.replaceWith) {
    const { data: old, error: e1 } = await db().from("hobbies").select("*").eq("id", b.id).single();
    if (e1 || !old) return bad("unknown hobby", 404);
    await db().from("hobbies").update({ archived_at: new Date().toISOString() }).eq("id", b.id);
    const { error } = await db().from("hobbies").insert({ name: String(b.replaceWith).slice(0, 40), color: b.color ?? old.color, slot: old.slot });
    if (error) return bad(error.message, 500);
    return Response.json({ ok: true });
  }
  const patch: Record<string, string> = {};
  if (typeof b.name === "string" && b.name.trim()) patch.name = b.name.trim().slice(0, 40);
  if (typeof b.color === "string" && /^#[0-9a-fA-F]{6}$/.test(b.color)) patch.color = b.color;
  const { error } = await db().from("hobbies").update(patch).eq("id", b.id);
  if (error) return bad(error.message, 500);
  return Response.json({ ok: true });
});
