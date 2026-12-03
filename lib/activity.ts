// Activity types, shared by server and client. Strava's sport_type is mapped to Michele's kinds.

export type Kind = "walk" | "hike" | "run" | "strength" | "swim" | "bike" | "hot_yoga" | "yoga" | "other";

export const KINDS: { key: Kind; label: string }[] = [
  { key: "run", label: "Run" },
  { key: "strength", label: "Strength" },
  { key: "bike", label: "Bike" },
  { key: "swim", label: "Swim" },
  { key: "hot_yoga", label: "Hot yoga" },
  { key: "yoga", label: "Yoga" },
  { key: "hike", label: "Hike" },
  { key: "walk", label: "Walk" },
  { key: "other", label: "Other" },
];

// Calendar colors per kind: walk orange, hike yellow, strength light blue, yoga pink, bike green, swim silver, other navy, run signature blue.
// Icons are navy on the light colors so they stay easy to see.
export const KIND_STYLE: Record<Kind, { bg: string; fg: string }> = {
  walk: { bg: "#FF7A1A", fg: "#172356" },
  hike: { bg: "#FFD25E", fg: "#172356" },
  strength: { bg: "#2E9BE6", fg: "#FFFFFF" },
  yoga: { bg: "#F28AB2", fg: "#172356" },
  hot_yoga: { bg: "#F28AB2", fg: "#172356" },
  run: { bg: "#1A4395", fg: "#FFFFFF" },
  bike: { bg: "#0E8A45", fg: "#FFFFFF" },
  // metallic silver, because learning to swim is special
  swim: { bg: "linear-gradient(135deg, #F6F8FA 0%, #C3C9D2 30%, #EEF1F5 50%, #A9B1BC 75%, #E3E7EC 100%)", fg: "#172356" },
  // anything else: navy, with an icon for its own sport where we have one (not listed in the key)
  other: { bg: "#172356", fg: "#FFFFFF" },
};

export function kindOf(sportType: string, name: string, manual?: string | null, description?: string | null): Kind {
  if (manual && KINDS.some((k) => k.key === manual)) return manual as Kind;
  const t = sportType.toLowerCase();
  if (t === "hike") return "hike";
  if (t === "walk") return "walk";
  if (t.includes("run")) return "run";
  if (t.includes("ride") || t === "velomobile" || t === "handcycle") return "bike";
  if (t.includes("swim")) return "swim";
  if (t === "yoga") return /\bhot\b|heatwise/i.test(`${name} ${description ?? ""}`) ? "hot_yoga" : "yoga"; // "hot" or Heatwise, in the title or description
  if (["weighttraining", "workout", "crossfit", "highintensityintervaltraining", "pilates"].includes(t)) return "strength";
  return "other";
}

// Which activity is the "main" icon for a day; walks only lead when they're all there is.
const PRIORITY: Kind[] = ["run", "strength", "bike", "swim", "hike", "hot_yoga", "yoga", "other", "walk"];

export type DayActivity = { kind: Kind; duration_s: number; distance_m: number; name: string; strava_id: number; manual_type: string | null; type: string };

export function summarizeDay(acts: DayActivity[]) {
  const kinds = Array.from(new Set(acts.map((a) => a.kind))).sort((a, b) => PRIORITY.indexOf(a) - PRIORITY.indexOf(b));
  const main = kinds[0] ?? null;
  const nonWalk = kinds.filter((k) => k !== "walk");
  const hasWalk = kinds.includes("walk");
  const typeOf = (k: Kind | null) => (k ? acts.find((a) => a.kind === k)?.type ?? null : null); // picks the icon for "other"
  const second = nonWalk.length > 1 ? nonWalk[1] : null;
  return {
    main,
    mainType: typeOf(main),
    second, // shown as a small icon badge
    secondType: typeOf(second),
    walkBadge: hasWalk && main !== "walk", // shown as a small dot
    extra: Math.max(0, nonWalk.length - 2),
  };
}

// Day types decide optional fuel add-ons (set by Michele in Settings; default none).
export type DayType = "rest" | "strength" | "short_run" | "long_run" | "short_ride" | "long_ride" | "swim" | "hike" | "hot_yoga" | "yoga";

export const DAY_TYPES: { key: DayType; label: string }[] = [
  { key: "rest", label: "Rest / walk" },
  { key: "strength", label: "Strength" },
  { key: "short_run", label: "Run under 60 min" },
  { key: "long_run", label: "Run 60+ min" },
  { key: "short_ride", label: "Ride under 60 min" },
  { key: "long_ride", label: "Ride 60+ min" },
  { key: "swim", label: "Swim" },
  { key: "hike", label: "Hike" },
  { key: "hot_yoga", label: "Hot yoga" },
  { key: "yoga", label: "Yoga" },
];

export function dayTypesOf(acts: DayActivity[]): DayType[] {
  const out = new Set<DayType>();
  for (const a of acts) {
    const long = a.duration_s >= 3600;
    if (a.kind === "run") out.add(long ? "long_run" : "short_run");
    else if (a.kind === "bike") out.add(long ? "long_ride" : "short_ride");
    else if (a.kind === "strength") out.add("strength");
    else if (a.kind === "swim") out.add("swim");
    else if (a.kind === "hike") out.add("hike");
    else if (a.kind === "hot_yoga") out.add("hot_yoga");
    else if (a.kind === "yoga") out.add("yoga");
  }
  return out.size ? Array.from(out) : ["rest"];
}

export type Addons = Partial<Record<DayType, { calories?: number; carbs_g?: number; protein_g?: number }>>;

// With several workouts in a day, the largest add-on wins (per nutrient).
export function addonFor(types: DayType[], addons: Addons | undefined) {
  const best = { calories: 0, carbs_g: 0, protein_g: 0 };
  for (const t of types) {
    const a = addons?.[t];
    if (!a) continue;
    best.calories = Math.max(best.calories, Number(a.calories) || 0);
    best.carbs_g = Math.max(best.carbs_g, Number(a.carbs_g) || 0);
    best.protein_g = Math.max(best.protein_g, Number(a.protein_g) || 0);
  }
  return best;
}

export function fmtDuration(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m} min`;
}

export function fmtMiles(m: number): string | null {
  if (!m) return null;
  return `${(m / 1609.344).toFixed(2)} mi`;
}
