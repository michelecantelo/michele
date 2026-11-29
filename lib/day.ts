// Client-side date helpers. Days are the phone's local calendar date as YYYY-MM-DD.

export function toDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function today(): string {
  return toDay(new Date());
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return toDay(new Date(y, m - 1, d + n));
}

export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Monday-start week containing `day`.
export function weekOf(day: string): string[] {
  const d = parseDay(day);
  const offset = (d.getDay() + 6) % 7;
  const monday = addDays(day, -offset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function prettyDay(day: string): string {
  return parseDay(day).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}
