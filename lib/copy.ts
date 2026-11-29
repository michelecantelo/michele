// All of the app's playful copy lives here (Michele's own lines from the spec), so lines can be
// added or edited in one place. Guardrails: never comment on bodies or appearance, never praise
// eating less, never use "guilt-free", "cheat", "earned it", "good/bad food" or "burn it off",
// and stay quiet (no cheeky line) when something is outside a range.

export type Line = { plain: string; bold: string; after?: string };

const pick = <T,>(arr: T[], seed: number) => arr[Math.abs(seed) % arr.length];

export const COPY = {
  morning: [{ plain: "rise & shine, ", bold: "superstar" }],
  afternoon: [{ plain: "don't forget to ", bold: "eat lunch!!" }],
  evening: [{ plain: "what's on tap ", bold: "this evening" }],
  log: [{ plain: "whatcha been ", bold: "snackin on", after: ", bestie?" }],
  saved: ["hell yeah girl!"],
  proteinInRange: "OK protein queen",
  water: "10/10 hydration",
  caffeine: "caffeination station",
  drinks: "drinky drink logged",
  thc: "a little treat for a little guy",
  supplements: "vitamins: secured",
  restDay: "rest day best day",
  activity: { plain: "Recent ", bold: "Shenanigans" },
  hobbies: { plain: "", bold: "hobbies", after: " & habits" },
  trends: { plain: "", bold: "trendy" },
  paused: { plain: "", bold: "pause mode!" },
  empty: "that's one secret you'll never tell? xoxo gossip girl",
  settings: { plain: "the ", bold: "control center" },
} satisfies Record<string, unknown>;

export function greeting(now = new Date()): Line {
  const h = now.getHours();
  const seed = now.getDate();
  if (h < 11) return pick(COPY.morning, seed);
  if (h < 17) return pick(COPY.afternoon, seed);
  return pick(COPY.evening, seed);
}

export function savedLine(): string {
  return pick(COPY.saved, Date.now());
}
