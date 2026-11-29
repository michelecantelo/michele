import "server-only";
import { db } from "@/lib/db";
import { addNutrients, Nutrients, Targets } from "@/lib/nutrients";

export type Settings = {
  show_calories: boolean;
  pantry: string;
  pause_from: string | null;
  pause_to: string | null;
  water_counts_drinks: boolean;
  dismissed_usual_signatures: string[];
};

export async function getSettings(): Promise<Settings> {
  const { data, error } = await db().from("settings").select("*").eq("id", 1).single();
  if (error) throw error;
  return data as Settings;
}

export async function getTargetsFor(day: string): Promise<{ values: Targets; effective_from: string } | null> {
  const { data, error } = await db()
    .from("targets")
    .select("effective_from, values")
    .lte("effective_from", day)
    .order("effective_from", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0] ? { values: data[0].values as Targets, effective_from: data[0].effective_from } : null;
}

export function isPaused(s: Settings, day: string): boolean {
  return !!(s.pause_from && s.pause_to && day >= s.pause_from && day <= s.pause_to);
}

export async function getDay(day: string) {
  const [food, quick, settings, targets] = await Promise.all([
    db().from("food_entries").select("*").eq("day", day).order("logged_at"),
    db().from("quick_logs").select("*").eq("day", day).order("logged_at"),
    getSettings(),
    getTargetsFor(day),
  ]);
  if (food.error) throw food.error;
  if (quick.error) throw quick.error;

  let totals: Nutrients = {};
  for (const e of food.data) totals = addNutrients(totals, e.totals);
  let caffeine = 0, drinks = 0, thc = 0, water = 0;
  const supplements: string[] = [];
  for (const q of quick.data) {
    totals = addNutrients(totals, q.nutrients);
    caffeine += Number(q.caffeine_mg);
    drinks += Number(q.std_drinks);
    thc += Number(q.thc_mg);
    water += Number(q.water_oz);
    if (q.category === "supplement") supplements.push(q.label);
  }

  return {
    day,
    entries: food.data,
    quick: quick.data,
    totals,
    caffeine_mg: caffeine,
    std_drinks: Math.round(drinks * 10) / 10,
    thc_mg: thc,
    water_oz: Math.round(water * 10) / 10,
    supplements,
    targets,
    settings,
    paused: isPaused(settings, day),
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
