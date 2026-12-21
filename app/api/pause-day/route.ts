import { NextRequest } from "next/server";
import { db, bad, isDate, safe } from "@/lib/db";

// POST { day, paused }: mark one day as not tracked (or track it again).
export const POST = safe(async function POST(request: NextRequest) {
  const b = await request.json().catch(() => null);
  if (!b || !isDate(b.day) || typeof b.paused !== "boolean") return bad("need day (YYYY-MM-DD) and paused (true/false)");
  const r = b.paused
    ? await db().from("paused_days").upsert({ day: b.day })
    : await db().from("paused_days").delete().eq("day", b.day);
  if (r.error) return bad(r.error.message, 500);
  return Response.json({ ok: true });
});
