import { db, bad, isDate, safe } from "@/lib/db";

// Receives daily Apple Health numbers from Michele's iPhone Shortcut.
// Auth: header "Authorization: Bearer <HEALTH_TOKEN>" (the Shortcut can't use the app's login cookie).
// Body: one day {day, steps, ...} or {days: [ ... ]}. Re-sending a day overwrites it, so the
// Shortcut can send the last few days every time and fill in any day it missed.

const FIELDS = ["active_kcal", "resting_kcal", "steps", "distance_mi", "sleep_min", "resting_hr", "hrv_ms"] as const;

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.\-]/g, ""));
  return isFinite(n) ? n : null;
}

export const POST = safe(async function POST(request: Request) {
  const token = process.env.HEALTH_TOKEN;
  if (!token) return bad("HEALTH_TOKEN is not set", 500);
  if (request.headers.get("authorization") !== `Bearer ${token}`) return bad("unauthorized", 401);

  const body = await request.json().catch(() => null);
  const days: Record<string, unknown>[] = Array.isArray(body?.days) ? body.days : body ? [body] : [];
  const rows = [];
  for (const d of days) {
    // Shortcuts may send dates like "2026-11-29" or "2026-11-29T00:00:00-05:00"
    const day = typeof d.day === "string" ? d.day.slice(0, 10) : "";
    if (!isDate(day)) return bad(`bad day: ${String(d.day)}`);
    const row: Record<string, unknown> = { day, updated_at: new Date().toISOString() };
    for (const f of FIELDS) if (f in d) row[f] = num(d[f]);
    rows.push(row);
  }
  if (!rows.length) return bad("no days sent");

  const { error } = await db().from("daily_health").upsert(rows, { onConflict: "day" });
  if (error) return bad(error.message, 500);
  return Response.json({ ok: true, saved: rows.map((r) => r.day) });
});
