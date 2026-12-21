import "server-only";
import { db } from "@/lib/db";
import { addNutrients, Nutrients, Targets } from "@/lib/nutrients";
import { Addons, addonFor, dayTypesOf, kindOf, DayActivity } from "@/lib/activity";

export type Settings = {
  show_calories: boolean;
  pantry: string;
  pause_from: string | null;
  pause_to: string | null;
  water_counts_drinks: boolean;
  dismissed_usual_signatures: string[];
};

function prevDay(day: string): string {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export type HealthDay = {
  day: string;
  active_kcal: number | null;
  resting_kcal: number | null;
  steps: number | null;
  distance_mi: number | null;
  sleep_min: number | null;
  resting_hr: number | null;
  hrv_ms: number | null;
};

export async function getSettings(): Promise<Settings> {
  const { data, error } = await db().from("settings").select("*").eq("id", 1).single();
  if (error) throw error;
  return data as Settings;
}

export async function getTargetsFor(day: string): Promise<{ values: Targets; effective_from: string; day_type_addons: Addons } | null> {
  const { data, error } = await db()
    .from("targets")
    .select("effective_from, values, day_type_addons")
    .lte("effective_from", day)
    .order("effective_from", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0]
    ? { values: data[0].values as Targets, effective_from: data[0].effective_from, day_type_addons: (data[0].day_type_addons ?? {}) as Addons }
    : null;
}

export function isPaused(s: Settings, day: string): boolean {
  return !!(s.pause_from && s.pause_to && day >= s.pause_from && day <= s.pause_to);
}

export async function getDay(day: string) {
  const [food, quick, settings, targets, health, healthPrev, acts, pausedDay] = await Promise.all([
    db().from("food_entries").select("*").eq("day", day).order("logged_at"),
    db().from("quick_logs").select("*").eq("day", day).order("logged_at"),
    getSettings(),
    getTargetsFor(day),
    db().from("daily_health").select("*").eq("day", day).maybeSingle(),
    db().from("daily_health").select("*").eq("day", prevDay(day)).maybeSingle(),
    db().from("activities").select("*").eq("day", day),
    db().from("paused_days").select("day").eq("day", day).maybeSingle(),
  ]);
  if (food.error) throw food.error;
  if (quick.error) throw quick.error;

  let totals: Nutrients = {};
  for (const e of food.data) totals = addNutrients(totals, e.totals);
  let caffeine = 0, drinks = 0, thc = 0, waterPlain = 0, waterDrinks = 0;
  let waterFood = 0;
  for (const e of food.data) for (const it of (e.items ?? []) as { fluid_oz?: number }[]) waterFood += Number(it.fluid_oz) || 0;
  const supplements: string[] = [];
  for (const q of quick.data) {
    totals = addNutrients(totals, q.nutrients);
    caffeine += Number(q.caffeine_mg);
    drinks += Number(q.std_drinks);
    thc += Number(q.thc_mg);
    if (q.category === "water") waterPlain += Number(q.water_oz);
    else if (q.category !== "alcohol") waterDrinks += Number(q.water_oz);
    if (q.category === "supplement") supplements.push(q.label);
  }

  // Workout day types can add fuel to the day's targets (amounts Michele sets; default none).
  const dayActs: DayActivity[] = (acts.error ? [] : acts.data).map((a) => ({
    ...a,
    duration_s: Number(a.duration_s),
    distance_m: Number(a.distance_m),
    kind: kindOf(a.type, a.name, a.manual_type, a.description),
  }));
  const dayTypes = dayTypesOf(dayActs);
  const addon = addonFor(dayTypes, targets?.day_type_addons);
  const adjusted: Targets = { ...(targets?.values ?? {}) };
  for (const k of ["calories", "carbs_g", "protein_g"] as const) {
    const add = addon[k];
    const t = adjusted[k];
    if (add && t) adjusted[k] = { ...(t.min !== undefined && { min: t.min + add }), ...(t.max !== undefined && { max: t.max + add }) };
  }

  return {
    day,
    dayTypes,
    addon,
    activities: dayActs,
    entries: food.data,
    quick: quick.data,
    totals,
    caffeine_mg: caffeine,
    std_drinks: Math.round(drinks * 10) / 10,
    thc_mg: thc,
    // Coffee, tea and drinks logged in the chat count toward water when that setting is on (it is by default for Michele).
    water_oz: Math.round((waterPlain + (settings.water_counts_drinks ? waterDrinks + waterFood : 0)) * 10) / 10,
    water_breakdown: {
      plain: Math.round(waterPlain * 10) / 10,
      drinks: settings.water_counts_drinks ? Math.round(waterDrinks * 10) / 10 : 0,
      food: settings.water_counts_drinks ? Math.round(waterFood * 10) / 10 : 0,
    },
    supplements,
    targets: targets ? { ...targets, values: adjusted, base: targets.values } : null,
    settings,
    // Off-tracking: either inside the settings date range, or this one day marked "not tracking".
    paused: isPaused(settings, day) || !!pausedDay.data,
    pause_kind: (pausedDay.data ? "day" : isPaused(settings, day) ? "range" : null) as "day" | "range" | null,
    // Apple Health numbers for this day (info only; never changes targets). Null until synced.
    // Sleep is stored on the day you woke up; activity on the day it happened.
    health: (health.error ? null : health.data) as HealthDay | null,
    healthPrev: (healthPrev.error ? null : healthPrev.data) as HealthDay | null,
  };
}

export type DayData = Awaited<ReturnType<typeof getDay>>;

// Normalized signature of a meal's item names, used to notice repeats for "Save as a usual?"
export function signatureOf(items: { name: string }[]): string {
  return items
    .map((i) => i.name.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim())
    .sort()
    .join("|");
}
