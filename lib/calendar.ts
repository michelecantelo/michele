import { addDays, today, weekOf, parseDay } from "@/lib/day";

// A 7-week (49-day) Monday-start grid ending with the week `weeksBack * 7` weeks before this one.
export function calendarWindow(pagesBack: number): { days: string[]; from: string; to: string; label: string } {
  const thisMonday = weekOf(today())[0];
  const lastMonday = addDays(thisMonday, -pagesBack * 49);
  const firstMonday = addDays(lastMonday, -42);
  const days = Array.from({ length: 49 }, (_, i) => addDays(firstMonday, i));
  const fmt = (d: string) => parseDay(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { days, from: days[0], to: days[48], label: `${fmt(days[0])} – ${fmt(days[48])}` };
}

export const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
