import { NextRequest } from "next/server";
import { db, bad, isDate, safe } from "@/lib/db";
import { addNutrients, Nutrients, Targets } from "@/lib/nutrients";
import { Addons, addonFor, dayTypesOf, kindOf } from "@/lib/activity";

// GET ?from&to: one row per day with totals, quick-log metrics, and that day's targets
// (the version active that day, plus any workout add-on). Past days never shift when targets change.
export const GET = safe(async function GET(request: NextRequest) {
  const from = request.nextUrl.searchParams.get("from");
  const to = request.nextUrl.searchParams.get("to");
  if (!isDate(from) || !isDate(to) || from > to) return bad("from and to must be YYYY-MM-DD, from <= to");
  const span = (new Date(to).getTime() - new Date(from).getTime()) / 86400_000;
  if (span > 400) return bad("range too long (max about 13 months)");

  const [food, quick, targets, acts, pausedDays] = await Promise.all([
    db().from("food_entries").select("day, totals, items").gte("day", from).lte("day", to),
    db().from("quick_logs").select("day, category, nutrients, caffeine_mg, std_drinks, thc_mg, water_oz").gte("day", from).lte("day", to),
    db().from("targets").select("effective_from, values, day_type_addons").lte("effective_from", to).order("effective_from"),
    db().from("activities").select("day, type, name, description, manual_type, duration_s, distance_m, strava_id").gte("day", from).lte("day", to),
    db().from("paused_days").select("day").gte("day", from).lte("day", to),
  ]);
  for (const r of [food, quick, targets, acts, pausedDays]) if (r.error) return bad(r.error.message, 500);
  const { data: st } = await db().from("settings").select("water_counts_drinks, pause_from, pause_to").eq("id", 1).maybeSingle();
  const off = new Set((pausedDays.data ?? []).map((p) => p.day as string));
  const isOff = (day: string) => off.has(day) || !!(st?.pause_from && st?.pause_to && day >= st.pause_from && day <= st.pause_to);
  const countDrinks = st?.water_counts_drinks ?? true;

  type Row = {
    day: string;
    logged: boolean;
    paused: boolean; // not tracked: left out of averages and the "logged X of Y" count
    totals: Nutrients;
    caffeine_mg: number;
    std_drinks: number;
    thc_mg: number;
    water_oz: number;
    supplements: number;
    targets: Targets;
  };
  const rows = new Map<string, Row>();
  const blank = (day: string): Row => ({ day, logged: false, paused: isOff(day), totals: {}, caffeine_mg: 0, std_drinks: 0, thc_mg: 0, water_oz: 0, supplements: 0, targets: {} });
  for (let d = new Date(from + "T12:00:00Z"); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = d.toISOString().slice(0, 10);
    rows.set(k, blank(k));
  }
  for (const f of food.data!) {
    const r = rows.get(f.day);
    if (!r) continue;
    r.logged = true;
    r.totals = addNutrients(r.totals, f.totals);
    if (countDrinks) for (const it of (f.items ?? []) as { fluid_oz?: number }[]) r.water_oz += Number(it.fluid_oz) || 0;
  }
  for (const q of quick.data!) {
    const r = rows.get(q.day);
    if (!r) continue;
    r.totals = addNutrients(r.totals, q.nutrients);
    r.caffeine_mg += Number(q.caffeine_mg);
    r.std_drinks += Number(q.std_drinks);
    r.thc_mg += Number(q.thc_mg);
    if (q.category === "water" || (countDrinks && q.category !== "alcohol")) r.water_oz += Number(q.water_oz);
    if (q.category === "supplement") r.supplements += 1;
  }
  const versions = targets.data! as { effective_from: string; values: Targets; day_type_addons: Addons }[];
  for (const r of rows.values()) {
    const v = [...versions].reverse().find((t) => t.effective_from <= r.day);
    if (!v) continue;
    const dayActs = acts.data!
      .filter((a) => a.day === r.day)
      .map((a) => ({ ...a, duration_s: Number(a.duration_s), distance_m: Number(a.distance_m), kind: kindOf(a.type, a.name, a.manual_type, a.description) }));
    const add = addonFor(dayTypesOf(dayActs), v.day_type_addons);
    const t: Targets = { ...v.values };
    for (const k of ["calories", "carbs_g", "protein_g"] as const) {
      const n = add[k];
      const cur = t[k];
      if (n && cur) t[k] = { ...(cur.min !== undefined && { min: cur.min + n }), ...(cur.max !== undefined && { max: cur.max + n }) };
    }
    r.targets = t;
  }
  for (const r of rows.values()) if (r.paused) r.logged = false;
  return Response.json({ from, to, days: Array.from(rows.values()) });
});
