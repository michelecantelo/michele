"use client";

import { useEffect, useState } from "react";
import { SectionTitle, api } from "@/components/ui";
import { ActivityIcon } from "@/components/ActivityIcon";
import { addDays, parseDay, today, toDay } from "@/lib/day";
import { DayActivity, KINDS, KIND_STYLE, Kind } from "@/lib/activity";

type Act = DayActivity & { day: string; start_time: string };

// Quarters are calendar quarters. Index 0 = Q1 2026 (the start of her synced history).
const FIRST = { year: 2026, q: 1 };

function quarterOf(day: string) {
  const d = parseDay(day);
  return { year: d.getFullYear(), q: Math.floor(d.getMonth() / 3) + 1 };
}
function bounds(year: number, q: number) {
  const from = toDay(new Date(year, (q - 1) * 3, 1));
  const to = toDay(new Date(year, q * 3, 0));
  return { from, to };
}
function prev(year: number, q: number) {
  return q === 1 ? { year: year - 1, q: 4 } : { year, q: q - 1 };
}
function next(year: number, q: number) {
  return q === 4 ? { year: year + 1, q: 1 } : { year, q: q + 1 };
}
const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);
const hours = (s: number) => (s >= 36000 ? `${Math.round(s / 3600)}h` : `${(s / 3600).toFixed(1).replace(/\.0$/, "")}h`);
const mins = (s: number) => (s >= 5400 ? `${(s / 3600).toFixed(1).replace(/\.0$/, "")}h` : `${Math.round(s / 60)}m`);
const miles = (m: number) => (m / 1609.344 >= 100 ? Math.round(m / 1609.344).toString() : (m / 1609.344).toFixed(1).replace(/\.0$/, ""));

// "RockClimbing" -> "Rock climbing", "StairStepper" -> "Stair stepper"
function prettyType(t: string) {
  const words = t.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function stats(acts: Act[], upTo?: string) {
  const list = upTo ? acts.filter((a) => a.day <= upTo) : acts;
  const workouts = list.filter((a) => a.kind !== "walk");
  const count = (k: Kind) => list.filter((a) => a.kind === k).length;
  return {
    strength: count("strength"),
    runs: count("run"),
    avgWorkout: workouts.length ? workouts.reduce((s, a) => s + a.duration_s, 0) / workouts.length : 0,
    morningWalks: list.filter((a) => a.kind === "walk" && new Date(a.start_time).getHours() < 9).length,
    activeDays: new Set(list.map((a) => a.day)).size,
    workouts: workouts.length,
    seconds: list.reduce((s, a) => s + a.duration_s, 0),
    meters: list.reduce((s, a) => s + a.distance_m, 0),
  };
}

export function QuarterStats({ refreshKey }: { refreshKey: number }) {
  const t = today();
  const current = quarterOf(t);
  const [sel, setSel] = useState(current);
  const [acts, setActs] = useState<Act[]>([]);
  const [prevActs, setPrevActs] = useState<Act[]>([]);

  const { from, to } = bounds(sel.year, sel.q);
  const isCurrent = sel.year === current.year && sel.q === current.q;
  const p = prev(sel.year, sel.q);
  const pb = bounds(p.year, p.q);

  useEffect(() => {
    let live = true;
    Promise.all([
      api<Act[]>(`/api/activities?from=${from}&to=${to}`).catch(() => []),
      isCurrent ? api<Act[]>(`/api/activities?from=${pb.from}&to=${pb.to}`).catch(() => []) : Promise.resolve([] as Act[]),
    ]).then(([a, b]) => {
      if (!live) return;
      setActs(a);
      setPrevActs(b);
    });
    return () => {
      live = false;
    };
  }, [from, to, isCurrent, pb.from, pb.to, refreshKey]);

  const total = daysBetween(from, to) + 1;
  const elapsed = isCurrent ? daysBetween(from, t) + 1 : total;
  const weeks = Math.max(1, elapsed / 7);
  const s = stats(acts);

  // Same point last quarter, for the current quarter only.
  const samePoint = addDays(pb.from, elapsed - 1);
  const showVs = isCurrent && !(p.year < FIRST.year || (p.year === FIRST.year && p.q < FIRST.q));
  const ps = stats(prevActs, samePoint);

  // One row per kind; "other" splits into its own sports (tennis, golf...), each with its icon.
  const byKind = new Map<string, { kind: Kind; type: string | null; label: string; n: number; s: number; m: number }>();
  for (const a of acts) {
    const key = a.kind === "other" ? `other:${a.type}` : a.kind;
    const label = a.kind === "other" ? prettyType(a.type) : KINDS.find((k) => k.key === a.kind)?.label ?? a.kind;
    const k = byKind.get(key) ?? { kind: a.kind, type: a.kind === "other" ? a.type : null, label, n: 0, s: 0, m: 0 };
    byKind.set(key, { ...k, n: k.n + 1, s: k.s + a.duration_s, m: k.m + a.distance_m });
  }
  const rows = Array.from(byKind.entries()).sort((a, b) => b[1].n - a[1].n);

  const canBack = sel.year > FIRST.year || sel.q > FIRST.q;
  const vs = (now: number, then: number, fmt: (n: number) => string = String) => {
    const d = now - then;
    if (!showVs || d === 0) return showVs ? `same as Q${p.q} by now` : null;
    return `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))} vs Q${p.q} by now`;
  };

  const ratio =
    !s.strength && !s.runs ? "–" : !s.runs ? "all strength" : !s.strength ? "all run" :
    s.strength >= s.runs ? `${(s.strength / s.runs).toFixed(1).replace(/\.0$/, "")} : 1` : `1 : ${(s.runs / s.strength).toFixed(1).replace(/\.0$/, "")}`;
  const small = [
    { label: "avg workout", value: s.avgWorkout ? mins(s.avgWorkout) : "–", sub: "not counting walks" },
    { label: "strength : run", value: ratio, sub: `${s.strength} strength, ${s.runs} runs` },
    { label: "morning walks", value: String(s.morningWalks), sub: "before 9am" },
  ];

  const tiles = [
    { label: "active days", value: String(s.activeDays), sub: vs(s.activeDays, ps.activeDays) },
    { label: "workouts", value: String(s.workouts), sub: `${(s.workouts / weeks).toFixed(1)} a week` },
    { label: "moving time", value: hours(s.seconds), sub: vs(s.seconds, ps.seconds, hours) },
    { label: "miles", value: miles(s.meters), sub: vs(s.meters, ps.meters, miles) },
  ];

  return (
    <section className="mx-4 card p-5 mt-4">
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => setSel(prev(sel.year, sel.q))}
          disabled={!canBack}
          className="w-10 h-10 rounded-full bg-cream grid place-items-center disabled:opacity-30"
          aria-label="Earlier quarter"
        >
          ‹
        </button>
        <div className="text-center">
          <SectionTitle>
            Q{sel.q} <span className="italic">{sel.year}</span>
          </SectionTitle>
          <p className="text-xs text-ink/50">
            {parseDay(from).toLocaleDateString(undefined, { month: "short" })} – {parseDay(to).toLocaleDateString(undefined, { month: "short" })}
          </p>
        </div>
        <button
          onClick={() => setSel(next(sel.year, sel.q))}
          disabled={isCurrent}
          className="w-10 h-10 rounded-full bg-cream grid place-items-center disabled:opacity-30"
          aria-label="Later quarter"
        >
          ›
        </button>
      </div>

      {isCurrent && (
        <div className="mb-4">
          <div className="flex justify-between text-xs text-ink/55 mb-1.5">
            <span>
              week {Math.min(13, Math.ceil(elapsed / 7))} of 13
            </span>
            <span>
              {total - elapsed} day{total - elapsed === 1 ? "" : "s"} left
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-mist overflow-hidden">
            <div className="h-full rounded-full bg-blue" style={{ width: `${(elapsed / total) * 100}%` }} />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        {tiles.map((x) => (
          <div key={x.label} className="bg-cream rounded-2xl p-3.5">
            <p className="text-xs text-ink/55">{x.label}</p>
            <p className="text-2xl font-bold leading-tight mt-0.5">{x.value}</p>
            {x.sub && <p className="text-[11px] text-ink/55 mt-0.5">{x.sub}</p>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2.5 mt-2.5">
        {small.map((x) => (
          <div key={x.label} className="bg-cream rounded-2xl p-3">
            <p className="text-[11px] text-ink/55 leading-tight">{x.label}</p>
            <p className="text-lg font-bold leading-tight mt-1 whitespace-nowrap">{x.value}</p>
            <p className="text-[10px] text-ink/55 mt-0.5 leading-tight">{x.sub}</p>
          </div>
        ))}
      </div>

      {rows.length > 0 && (
        <ul className="mt-4 space-y-2">
          {rows.map(([key, v]) => {
            const showMiles = ["run", "bike", "walk", "hike"].includes(v.kind) && v.m > 0;
            return (
              <li key={key} className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full grid place-items-center shrink-0" style={{ background: KIND_STYLE[v.kind].bg, color: KIND_STYLE[v.kind].fg }}>
                  <ActivityIcon kind={v.kind} type={v.type} size={16} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold truncate leading-tight">{v.label}</span>
                  <span className="block text-[11px] text-ink/55">avg {mins(v.s / v.n)}</span>
                </span>
                <span className="text-sm text-ink/60 tabular-nums shrink-0">
                  {v.n}× · {hours(v.s)}
                  {showMiles ? ` · ${miles(v.m)} mi` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {!acts.length && <p className="text-sm text-ink/50 mt-4">nothing logged this quarter yet</p>}
    </section>
  );
}
