"use client";

import { useEffect, useMemo, useState } from "react";
import { Headline, SectionTitle, api } from "@/components/ui";
import { MacroDonut } from "@/components/MacroDonut";
import { COPY } from "@/lib/copy";
import { today, addDays, parseDay, toDay, weekOf } from "@/lib/day";
import { closeness, CLOSENESS_KEYS, NutrientKey, Nutrients, NUTRIENTS, overallCloseness, round, Target, Targets } from "@/lib/nutrients";

type Day = {
  day: string;
  logged: boolean;
  paused?: boolean;
  totals: Nutrients;
  caffeine_mg: number;
  std_drinks: number;
  thc_mg: number;
  water_oz: number;
  supplements: number;
  targets: Targets;
};
type Mode = "day" | "week" | "month" | "custom";
type Range = { from: string; to: string; label: string };

function rangeFor(mode: Mode, anchor: string, custom: { from: string; to: string }): Range {
  const d = parseDay(anchor);
  if (mode === "day") return { from: anchor, to: anchor, label: d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) };
  if (mode === "week") {
    const w = weekOf(anchor);
    const f = (x: string) => parseDay(x).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    return { from: w[0], to: w[6], label: `${f(w[0])} – ${f(w[6])}` };
  }
  if (mode === "month") {
    const first = toDay(new Date(d.getFullYear(), d.getMonth(), 1));
    const last = toDay(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    return { from: first, to: last, label: d.toLocaleDateString(undefined, { month: "long", year: "numeric" }) };
  }
  const f = (x: string) => parseDay(x).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { from: custom.from, to: custom.to, label: `${f(custom.from)} – ${f(custom.to)}` };
}

function step(mode: Mode, anchor: string, n: number): string {
  if (mode === "day") return addDays(anchor, n);
  if (mode === "week") return addDays(anchor, 7 * n);
  const d = parseDay(anchor);
  return toDay(new Date(d.getFullYear(), d.getMonth() + n, 1));
}

function summarize(days: Day[]) {
  const t = today();
  const past = days.filter((d) => d.day <= t && !d.paused);
  const logged = past.filter((d) => d.logged);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const close: Record<string, number | null> = {};
  for (const k of CLOSENESS_KEYS) close[k] = avg(logged.map((d) => closeness(d.totals[k] ?? 0, d.targets[k])).filter((v): v is number => v !== null));
  close.overall = avg(logged.map((d) => overallCloseness(d.totals, d.targets)).filter((v): v is number => v !== null));
  const intake: Partial<Record<NutrientKey, number | null>> = {};
  for (const n of NUTRIENTS) intake[n.key] = avg(logged.map((d) => d.totals[n.key] ?? 0));
  return {
    close,
    intake,
    loggedDays: logged.length,
    pastDays: past.length,
    caffeine: avg(past.map((d) => d.caffeine_mg)),
    drinks: past.reduce((a, d) => a + d.std_drinks, 0),
    thc: past.reduce((a, d) => a + d.thc_mg, 0),
    drinkDays: past.filter((d) => d.std_drinks > 0).length,
    thcDays: past.filter((d) => d.thc_mg > 0).length,
    water: avg(past.map((d) => d.water_oz)),
    supplementDays: past.filter((d) => d.supplements > 0).length,
  };
}

const LABEL: Record<string, string> = { protein_g: "Protein", carbs_g: "Carbs", fat_g: "Fat", sat_fat_g: "Sat fat", overall: "Overall" };
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${Math.round(v)}%`);

export default function TrendsPage() {
  const [mode, setMode] = useState<Mode>("week");
  const [anchorA, setAnchorA] = useState(today());
  const [anchorB, setAnchorB] = useState(step("week", today(), -1));
  const [custom, setCustom] = useState({ from: addDays(today(), -13), to: today() });
  const [customB, setCustomB] = useState({ from: addDays(today(), -27), to: addDays(today(), -14) });
  const [compare, setCompare] = useState(false);
  const [daysA, setDaysA] = useState<Day[]>([]);
  const [daysB, setDaysB] = useState<Day[]>([]);
  const [showCal, setShowCal] = useState(true);
  const [error, setError] = useState("");

  const A = rangeFor(mode, anchorA, custom);
  const B = rangeFor(mode, anchorB, customB);

  useEffect(() => {
    api<{ show_calories: boolean }>("/api/settings").then((s) => setShowCal(s.show_calories)).catch(() => {});
  }, []);
  useEffect(() => {
    setError("");
    api<{ days: Day[] }>(`/api/trends?from=${A.from}&to=${A.to}`)
      .then((r) => setDaysA(r.days))
      .catch((e) => setError(e.message));
  }, [A.from, A.to]);
  useEffect(() => {
    if (!compare) return;
    api<{ days: Day[] }>(`/api/trends?from=${B.from}&to=${B.to}`)
      .then((r) => setDaysB(r.days))
      .catch(() => {});
  }, [compare, B.from, B.to]);

  const sA = useMemo(() => summarize(daysA), [daysA]);
  const sB = useMemo(() => summarize(daysB), [daysB]);

  function changeMode(m: Mode) {
    setMode(m);
    setAnchorA(today());
    setAnchorB(m === "custom" ? today() : step(m, today(), -1));
  }

  const chartKeys: NutrientKey[] = [...(showCal ? (["calories"] as NutrientKey[]) : []), "protein_g", "carbs_g", "fat_g", "sat_fat_g", "fiber_g"];

  return (
    <main className="space-y-4">
      <Headline line={COPY.trends} kicker="the receipts" />

      {/* Period controls */}
      <section className="mx-4 card p-4">
        <div className="grid grid-cols-4 gap-1 bg-cream rounded-full p-1">
          {(["day", "week", "month", "custom"] as Mode[]).map((m) => (
            <button key={m} onClick={() => changeMode(m)} className={`rounded-full py-2 text-sm font-semibold ${mode === m ? "bg-blue text-white" : "text-ink/60"}`}>
              {m}
            </button>
          ))}
        </div>
        <PeriodPicker mode={mode} range={A} onStep={(n) => setAnchorA(step(mode, anchorA, n))} custom={custom} setCustom={setCustom} />
        <label className="flex items-center justify-between mt-3 text-sm font-medium">
          compare with another {mode === "custom" ? "range" : mode}
          <button
            type="button"
            onClick={() => setCompare(!compare)}
            aria-pressed={compare}
            className={`w-12 h-7 rounded-full p-1 transition ${compare ? "bg-blue" : "bg-mist"}`}
          >
            <span className={`block w-5 h-5 rounded-full bg-white transition ${compare ? "translate-x-5" : ""}`} />
          </button>
        </label>
        {compare && <PeriodPicker mode={mode} range={B} onStep={(n) => setAnchorB(step(mode, anchorB, n))} custom={customB} setCustom={setCustomB} muted />}
      </section>

      {error && <p className="mx-6 text-sm text-ink/60">{error}</p>}

      {/* Closeness */}
      <section className="mx-4 card p-5">
        <SectionTitle star>in range</SectionTitle>
        <p className="text-xs text-ink/50 mb-4">
          logged {sA.loggedDays} of {sA.pastDays} day{sA.pastDays === 1 ? "" : "s"}
          {compare && ` · vs ${sB.loggedDays} of ${sB.pastDays}`}
        </p>
        <div className="grid grid-cols-5 gap-2 text-center">
          {[...CLOSENESS_KEYS, "overall"].map((k) => (
            <div key={k} className={`rounded-2xl py-3 ${k === "overall" ? "bg-blue text-white" : "bg-cream"}`}>
              <p className="font-bold text-lg leading-none">{pct(sA.close[k])}</p>
              {compare && <p className={`text-[11px] mt-1 ${k === "overall" ? "text-white/75" : "text-ink/45"}`}>{pct(sB.close[k])}</p>}
              <p className={`text-[11px] mt-1 ${k === "overall" ? "text-white/80" : "text-ink/55"}`}>{LABEL[k]}</p>
            </div>
          ))}
        </div>
        {compare && <p className="text-[11px] text-ink/40 mt-2">top: {A.label} · small: {B.label}</p>}
      </section>

      {/* Macro split (average over logged days in the period) */}
      <section className="mx-4 card p-5">
        <SectionTitle>macro split</SectionTitle>
        <p className="text-xs text-ink/50 mb-4">{mode === "day" ? "share of the day's calories" : "average share of calories on logged days"}</p>
        <MacroDonut
          totals={{ protein_g: sA.intake.protein_g ?? 0, carbs_g: sA.intake.carbs_g ?? 0, fat_g: sA.intake.fat_g ?? 0 }}
          targets={[...daysA].reverse().find((d) => d.day <= today() && Object.keys(d.targets).length)?.targets}
          compare={compare ? { protein_g: sB.intake.protein_g ?? 0, carbs_g: sB.intake.carbs_g ?? 0, fat_g: sB.intake.fat_g ?? 0 } : undefined}
          compareLabel={B.label}
        />
      </section>

      {/* Month heatmap */}
      {mode === "month" && (
        <section className="mx-4 card p-5">
          <SectionTitle>the month</SectionTitle>
          <Heatmap days={daysA} onPick={(d) => { setMode("day"); setAnchorA(d); setAnchorB(addDays(d, -1)); }} />
        </section>
      )}

      {/* Range charts or day details */}
      <section className="mx-4 card p-5 space-y-5">
        <SectionTitle>{mode === "day" ? "the day" : "daily intake"}</SectionTitle>
        {mode === "day" ? (
          <DayDetail day={daysA[0]} other={compare ? daysB[0] : undefined} showCal={showCal} />
        ) : (
          <>
            <div className="flex gap-4 text-xs text-ink/60 -mt-2">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue" /> in range</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-tangerine" /> over</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-pink" /> under</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-2.5 rounded-sm bg-sky/40" /> target</span>
            </div>
            {chartKeys.map((k) => <RangeChart key={k} k={k} days={daysA} avgA={sA.intake[k] ?? null} avgB={compare ? sB.intake[k] ?? null : undefined} />)}
          </>
        )}
      </section>

      {/* Everything else */}
      <section className="mx-4 card p-5">
        <SectionTitle>sips & such</SectionTitle>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Stat label="caffeine / day" a={sA.caffeine} b={compare ? sB.caffeine : undefined} unit="mg" />
          <Stat label="water / day" a={sA.water} b={compare ? sB.water : undefined} unit="oz" />
          <Freq label="drinks" days={sA.drinkDays} of={sA.pastDays} total={`${Math.round(sA.drinks * 10) / 10} drinks`} b={compare ? { days: sB.drinkDays, of: sB.pastDays } : undefined} />
          <Freq label="THC" days={sA.thcDays} of={sA.pastDays} total={`${Math.round(sA.thc * 100) / 100} mg`} b={compare ? { days: sB.thcDays, of: sB.pastDays } : undefined} />
          <Stat label="supplement days" a={sA.supplementDays} b={compare ? sB.supplementDays : undefined} unit="" />
        </div>
      </section>
    </main>
  );
}

function PeriodPicker({
  mode,
  range,
  onStep,
  custom,
  setCustom,
  muted = false,
}: {
  mode: Mode;
  range: Range;
  onStep: (n: number) => void;
  custom: { from: string; to: string };
  setCustom: (c: { from: string; to: string }) => void;
  muted?: boolean;
}) {
  if (mode === "custom")
    return (
      <div className={`flex items-center gap-2 mt-3 ${muted ? "opacity-80" : ""}`}>
        <input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} className="flex-1 bg-cream rounded-xl px-3 py-2 text-sm" aria-label="From" />
        <span className="text-ink/40">to</span>
        <input type="date" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} className="flex-1 bg-cream rounded-xl px-3 py-2 text-sm" aria-label="To" />
      </div>
    );
  const atEnd = range.to >= today();
  return (
    <div className={`flex items-center justify-between mt-3 ${muted ? "opacity-80" : ""}`}>
      <button onClick={() => onStep(-1)} className="w-10 h-10 rounded-full bg-cream grid place-items-center" aria-label="Previous">
        ‹
      </button>
      <p className={`font-semibold ${muted ? "text-sm text-ink/60" : ""}`}>{range.label}</p>
      <button onClick={() => onStep(1)} disabled={atEnd} className="w-10 h-10 rounded-full bg-cream grid place-items-center disabled:opacity-30" aria-label="Next">
        ›
      </button>
    </div>
  );
}

function RangeChart({ k, days, avgA, avgB }: { k: NutrientKey; days: Day[]; avgA: number | null; avgB?: number | null }) {
  const n = NUTRIENTS.find((x) => x.key === k)!;
  const t = today();
  const W = 320;
  const H = 110;
  const pad = 6;
  const vals = days.map((d) => (d.logged && d.day <= t ? d.totals[k] ?? 0 : null));
  const tops = days.map((d) => d.targets[k]?.max ?? d.targets[k]?.min ?? 0);
  const lows = days.map((d) => d.targets[k]?.min).filter((v): v is number => v !== undefined);
  const seen = [...vals.filter((v): v is number => v !== null), ...lows];
  const hasLimitOnly = days.some((d) => d.targets[k]?.max !== undefined && d.targets[k]?.min === undefined);
  const yMax = Math.max(1, ...vals.map((v) => v ?? 0), ...tops) * 1.12;
  // Zoom to the useful range (limits like sat fat keep zero so "under" stays visible).
  const yMin = hasLimitOnly || !seen.length ? 0 : Math.max(0, Math.min(...seen) * 0.75);
  const colW = (W - pad * 2) / Math.max(1, days.length);
  const y = (v: number) => H - pad - ((Math.max(yMin, v) - yMin) / (yMax - yMin)) * (H - pad * 2);
  const band = (tg: Target | undefined) => (tg ? { lo: tg.min ?? 0, hi: tg.max ?? yMax } : null);
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm mb-1.5">
        <span className="font-semibold">{n.label}</span>
        <span className="text-ink/60">
          avg <b className="text-ink">{avgA === null ? "–" : round(avgA, n.unit)}</b>
          {avgB !== undefined && <span className="text-ink/45"> vs {avgB === null ? "–" : round(avgB, n.unit)}</span>} {n.unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${n.label} per day against target`}>
        <rect x="0" y="0" width={W} height={H} rx="10" fill="#F3F4F6" />
        {days.map((d, i) => {
          const b = band(d.targets[k]);
          if (!b) return null;
          return <rect key={d.day} x={pad + i * colW} y={y(b.hi)} width={colW + 0.5} height={Math.max(1, y(b.lo) - y(b.hi))} fill="rgba(46,155,230,0.35)" />;
        })}
        {vals.map((v, i) => {
          if (v === null) return null;
          const tg = days[i].targets[k];
          // orange = over the target, pink = under it, blue = in range (or no target)
          const fill = tg?.max !== undefined && v > tg.max ? "#FF7A1A" : tg?.min !== undefined && v < tg.min ? "#F28AB2" : "#1A4395";
          return <circle key={i} cx={pad + i * colW + colW / 2} cy={y(v)} r={days.length > 14 ? 3.4 : 4.8} fill={fill} />;
        })}
      </svg>
    </div>
  );
}

function Heatmap({ days, onPick }: { days: Day[]; onPick: (d: string) => void }) {
  if (!days.length) return null;
  const t = today();
  const lead = (parseDay(days[0].day).getDay() + 6) % 7;
  return (
    <div className="grid grid-cols-7 gap-1.5 mt-3">
      {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
        <span key={i} className="text-[11px] font-semibold text-ink/45 text-center">
          {d}
        </span>
      ))}
      {Array.from({ length: lead }, (_, i) => (
        <span key={`b${i}`} />
      ))}
      {days.map((d) => {
        const c = d.logged ? overallCloseness(d.totals, d.targets) : null;
        const future = d.day > t;
        return (
          <button
            key={d.day}
            disabled={future}
            onClick={() => onPick(d.day)}
            aria-label={`${d.day}: ${d.paused ? "not tracked" : c === null ? "not logged" : `${Math.round(c)}% in range`}`}
            className="aspect-square rounded-xl grid place-items-center text-xs font-semibold"
            style={d.paused ? { background: "transparent", border: "1.5px dashed #C3C9D2", color: "rgba(17,17,17,0.45)" } : {
              background: c === null ? (future ? "rgba(228,230,234,0.5)" : "#E4E6EA") : `rgba(26,67,149,${0.18 + 0.82 * (c / 100)})`,
              color: c !== null && c > 45 ? "#FFFFFF" : "#111111",
            }}
          >
            {parseDay(d.day).getDate()}
          </button>
        );
      })}
      <p className="col-span-7 text-[11px] text-ink/45 mt-1">darker = closer to your targets. gray = not logged. dashed = not tracked. tap a day to open it.</p>
    </div>
  );
}

function DayDetail({ day, other, showCal }: { day?: Day; other?: Day; showCal: boolean }) {
  if (!day) return null;
  if (!day.logged) return <p className="text-sm text-ink/50">{COPY.empty}</p>;
  const keys = NUTRIENTS.filter((n) => (showCal || n.key !== "calories") && (n.group !== "micro" || (day.totals[n.key] ?? 0) > 0));
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
      {keys.map((n) => {
        const tg = day.targets[n.key];
        return (
          <div key={n.key} className="flex justify-between border-b border-mist py-1.5">
            <span className="text-ink/60">{n.label}</span>
            <span className="font-medium">
              <span
                className={
                  tg?.max !== undefined && (day.totals[n.key] ?? 0) > tg.max
                    ? "text-tangerine"
                    : tg?.min !== undefined && (day.totals[n.key] ?? 0) < tg.min
                      ? "text-pink"
                      : ""
                }
              >
                {round(day.totals[n.key], n.unit)}
              </span>
              {tg && <span className="text-ink/40">{tg.min !== undefined && tg.max !== undefined ? ` / ${tg.min}–${tg.max}` : tg.max !== undefined ? ` / ≤${tg.max}` : ` / ${tg.min}+`}</span>}
              {other?.logged && <span className="text-ink/40"> (vs {round(other.totals[n.key], n.unit)})</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Stat({ label, a, b, unit, decimals = 0 }: { label: string; a: number | null; b?: number | null; unit: string; decimals?: number }) {
  const f = (v: number | null | undefined) => (v === null || v === undefined ? "–" : (Math.round(v * 10 ** decimals) / 10 ** decimals).toString());
  return (
    <div className="bg-cream rounded-2xl p-3">
      <p className="font-bold text-lg leading-tight">
        {f(a)} <span className="text-xs font-medium text-ink/50">{unit}</span>
      </p>
      {b !== undefined && <p className="text-xs text-ink/45">vs {f(b)} {unit}</p>}
      <p className="text-[11px] text-ink/55 mt-0.5">{label}</p>
    </div>
  );
}

// "every other day", "about once a week", etc. from how many days in the period had any.
function frequency(days: number, of: number): string {
  if (!of) return "–";
  if (days === 0) return "none";
  if (of === 1) return "yes";
  const ratio = days / of;
  if (ratio >= 0.8) return "daily";
  const every = Math.round(1 / ratio);
  if (every <= 1) return "most days";
  if (every === 2) return "every other day";
  if (every <= 5) return `every ${every} days`;
  if (every <= 9) return "about once a week";
  if (every <= 17) return "about every 2 weeks";
  if (every <= 24) return "about every 3 weeks";
  return "about once a month or less";
}

function Freq({ label, days, of, total, b }: { label: string; days: number; of: number; total: string; b?: { days: number; of: number } }) {
  return (
    <div className="bg-cream rounded-2xl p-3">
      <p className="font-bold leading-tight">{frequency(days, of)}</p>
      <p className="text-[11px] text-ink/55 mt-0.5">
        {label} · {days} of {of} day{of === 1 ? "" : "s"}
        {days > 0 && ` · ${total}`}
      </p>
      {b && <p className="text-[11px] text-ink/45">vs {frequency(b.days, b.of)}</p>}
    </div>
  );
}
