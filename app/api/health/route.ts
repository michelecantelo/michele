import { db, bad, isDate, safe } from "@/lib/db";
import { recordError } from "@/lib/errors";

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

  const raw = await request.text();
  let body: { data?: { metrics?: HaeMetric[] }; days?: unknown } | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    await recordError("server", "POST /api/health", "body was not JSON", raw.slice(0, 3000));
    return bad("body must be JSON");
  }
  // Accept the Health Auto Export app's format ({data:{metrics:[...]}}) as well as our own simple one.
  const days: Record<string, unknown>[] = body?.data?.metrics
    ? fromHealthAutoExport(body.data.metrics)
    : Array.isArray(body?.days)
      ? body.days
      : body
        ? [body]
        : [];
  const rows = [];
  for (const d of days) {
    // Shortcuts may send dates like "2026-11-29" or "2026-11-29T00:00:00-05:00"
    const day = typeof d.day === "string" ? d.day.slice(0, 10) : "";
    if (!isDate(day)) {
      await recordError("server", "POST /api/health", `bad day: ${String(d.day)}`, raw.slice(0, 4000));
      return bad(`bad day: ${String(d.day)}`);
    }
    const row: Record<string, unknown> = { day, updated_at: new Date().toISOString() };
    for (const f of FIELDS) if (f in d) row[f] = num(d[f]);
    rows.push(row);
  }
  // Note anything unexpected so the format can be adjusted (visible in Settings > diagnostics).
  if (body?.data?.metrics) {
    const known = ["step_count", "walking_running_distance", "active_energy", "resting_heart_rate", "sleep_analysis"];
    const names = body.data.metrics.map((m) => m.name ?? "?");
    const unknown = names.filter((n) => !known.includes(n) && !n.includes("basal_energy") && n !== "resting_energy" && !n.startsWith("heart_rate_variability"));
    if (unknown.length || !rows.length) {
      await recordError("server", "POST /api/health", `unrecognized health metrics: ${unknown.join(", ") || "(none)"}; days parsed: ${rows.length}`, raw.slice(0, 4000));
    }
  } else if (!rows.length) {
    await recordError("server", "POST /api/health", "health payload had no days", raw.slice(0, 4000));
  }
  if (!rows.length) return bad("no days sent");

  const { error } = await db().from("daily_health").upsert(rows, { onConflict: "day" });
  if (error) return bad(error.message, 500);
  return Response.json({ ok: true, saved: rows.map((r) => r.day) });
});

type HaeMetric = { name?: string; units?: string; data?: Record<string, unknown>[] };

// Health Auto Export sends metrics like step_count, walking_running_distance, active_energy,
// basal_energy_burned, resting_heart_rate, heart_rate_variability and sleep_analysis, with dates
// like "2026-11-29 00:00:00 -0500" (the first 10 characters are the local date).
function fromHealthAutoExport(metrics: HaeMetric[]): Record<string, unknown>[] {
  const byDay = new Map<string, Record<string, number>>();
  const counts = new Map<string, number>();
  const put = (day: string, field: string, v: number, mode: "sum" | "avg") => {
    if (!isDate(day) || !isFinite(v)) return;
    const row = byDay.get(day) ?? {};
    if (mode === "sum") row[field] = (row[field] ?? 0) + v;
    else {
      const key = `${day}:${field}`;
      const n = counts.get(key) ?? 0;
      row[field] = ((row[field] ?? 0) * n + v) / (n + 1);
      counts.set(key, n + 1);
    }
    byDay.set(day, row);
  };
  for (const m of metrics) {
    const name = (m.name ?? "").toLowerCase();
    const units = (m.units ?? "").toLowerCase();
    for (const p of m.data ?? []) {
      const day = String(p.date ?? "").slice(0, 10);
      const qty = Number(p.qty);
      if (name === "step_count") put(day, "steps", qty, "sum");
      else if (name === "walking_running_distance") put(day, "distance_mi", units.startsWith("km") ? qty * 0.621371 : units === "m" ? qty / 1609.344 : qty, "sum");
      else if (name === "active_energy") put(day, "active_kcal", units === "kj" ? qty / 4.184 : qty, "sum");
      else if (name.includes("basal_energy") || name === "resting_energy") put(day, "resting_kcal", units === "kj" ? qty / 4.184 : qty, "sum");
      else if (name === "resting_heart_rate") put(day, "resting_hr", qty, "avg");
      else if (name.startsWith("heart_rate_variability")) put(day, "hrv_ms", qty, "avg");
      else if (name === "sleep_analysis") {
        // Filed under the day you woke up.
        const wake = String(p.sleepEnd ?? p.date ?? "").slice(0, 10);
        const hours = Number(p.totalSleep) || [p.asleep, p.core, p.deep, p.rem].reduce<number>((a, x) => a + (Number(x) || 0), 0);
        if (hours > 0) put(wake, "sleep_min", hours * 60, "sum");
      }
    }
  }
  return Array.from(byDay.entries()).map(([day, row]) => ({ day, ...row }));
}
