// Every nutrient the app tracks. Keys are used in JSON columns and in the Claude tool schema.
export type NutrientKey =
  | "calories"
  | "protein_g"
  | "carbs_g"
  | "fat_g"
  | "fiber_g"
  | "sugar_g"
  | "sat_fat_g"
  | "trans_fat_g"
  | "cholesterol_mg"
  | "soluble_fiber_g"
  | "sodium_mg"
  | "iron_mg"
  | "b12_mcg"
  | "zinc_mg"
  | "calcium_mg"
  | "vit_d_iu"
  | "iodine_mcg"
  | "omega3_g"
  | "choline_mg"
  | "niacin_mg";

export type Nutrients = Partial<Record<NutrientKey, number>>;

export const NUTRIENTS: { key: NutrientKey; label: string; unit: string; group: "macro" | "heart" | "micro" }[] = [
  { key: "calories", label: "Calories", unit: "kcal", group: "macro" },
  { key: "protein_g", label: "Protein", unit: "g", group: "macro" },
  { key: "carbs_g", label: "Carbs", unit: "g", group: "macro" },
  { key: "fat_g", label: "Fat", unit: "g", group: "macro" },
  { key: "fiber_g", label: "Fiber", unit: "g", group: "macro" },
  { key: "sugar_g", label: "Sugar", unit: "g", group: "macro" },
  { key: "sat_fat_g", label: "Saturated fat", unit: "g", group: "heart" },
  { key: "trans_fat_g", label: "Trans fat", unit: "g", group: "heart" },
  { key: "cholesterol_mg", label: "Cholesterol", unit: "mg", group: "heart" },
  { key: "soluble_fiber_g", label: "Soluble fiber", unit: "g", group: "heart" },
  { key: "sodium_mg", label: "Sodium", unit: "mg", group: "micro" },
  { key: "iron_mg", label: "Iron", unit: "mg", group: "micro" },
  { key: "b12_mcg", label: "B12", unit: "mcg", group: "micro" },
  { key: "zinc_mg", label: "Zinc", unit: "mg", group: "micro" },
  { key: "calcium_mg", label: "Calcium", unit: "mg", group: "micro" },
  { key: "vit_d_iu", label: "Vitamin D", unit: "IU", group: "micro" },
  { key: "iodine_mcg", label: "Iodine", unit: "mcg", group: "micro" },
  { key: "omega3_g", label: "Omega-3", unit: "g", group: "micro" },
  { key: "choline_mg", label: "Choline", unit: "mg", group: "micro" },
  { key: "niacin_mg", label: "Niacin (B3)", unit: "mg", group: "micro" },
];

export const NUTRIENT_KEYS = NUTRIENTS.map((n) => n.key);

export function addNutrients(a: Nutrients, b: Nutrients | null | undefined, times = 1): Nutrients {
  const out: Nutrients = { ...a };
  if (!b) return out;
  for (const k of NUTRIENT_KEYS) {
    const v = b[k];
    if (typeof v === "number" && isFinite(v)) out[k] = (out[k] ?? 0) + v * times;
  }
  return out;
}

export function round(n: number | undefined, unit: string): string {
  if (n === undefined) return "0";
  if (unit === "kcal" || unit === "mg" || unit === "IU" || unit === "mcg") return Math.round(n).toString();
  return (Math.round(n * 10) / 10).toString();
}

// A target is either a range (min..max) or a limit (max only).
export type Target = { min?: number; max?: number };
export type Targets = Partial<Record<NutrientKey, Target>>;

// Closeness: 100 inside the range; outside, 100 minus distance to the nearest edge as a percent of that edge.
export function closeness(value: number, t: Target | undefined): number | null {
  if (!t || (t.min === undefined && t.max === undefined)) return null;
  if (t.min !== undefined && value < t.min) return Math.max(0, 100 - ((t.min - value) / t.min) * 100);
  if (t.max !== undefined && value > t.max) return Math.max(0, 100 - ((value - t.max) / t.max) * 100);
  return 100;
}

export const CLOSENESS_KEYS: NutrientKey[] = ["protein_g", "carbs_g", "fat_g", "sat_fat_g"];

export function overallCloseness(totals: Nutrients, targets: Targets): number | null {
  const vals = CLOSENESS_KEYS.map((k) => closeness(totals[k] ?? 0, targets[k])).filter((v): v is number => v !== null);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

// General reference amounts for adult women (19-50), from the NIH Office of Dietary Supplements
// (RDA, or AI where no RDA exists). Shown for context only; not personal targets.
export const REFERENCE: Partial<Record<NutrientKey, { amount: number; kind: "about" | "limit"; note?: string }>> = {
  iron_mg: { amount: 18, kind: "about", note: "NIH notes vegetarians may need about 1.8× this" },
  b12_mcg: { amount: 2.4, kind: "about" },
  zinc_mg: { amount: 8, kind: "about" },
  calcium_mg: { amount: 1000, kind: "about" },
  vit_d_iu: { amount: 2000, kind: "about", note: "your doctor's recommendation (NIH general amount: 600 IU)" },
  iodine_mcg: { amount: 150, kind: "about" },
  omega3_g: { amount: 1.1, kind: "about", note: "ALA, plant omega-3" },
  choline_mg: { amount: 425, kind: "about" },
  niacin_mg: { amount: 14, kind: "about", note: "upper limit for supplements: 35 mg" },
  sodium_mg: { amount: 2300, kind: "limit" },
};
