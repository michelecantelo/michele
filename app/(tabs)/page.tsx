"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Headline, SectionTitle, Sheet, Toast, api } from "@/components/ui";
import { NutrientBar } from "@/components/NutrientBar";
import { MacroDonut } from "@/components/MacroDonut";
import { COPY, greeting } from "@/lib/copy";
import { today, weekOf, parseDay, prettyDay, addDays } from "@/lib/day";
import { NUTRIENTS, NutrientKey, Nutrients, REFERENCE, overallCloseness, round, closeness } from "@/lib/nutrients";
import { DAY_TYPES } from "@/lib/activity";
import type { DayData } from "@/lib/data";

type Option = {
  id: string;
  category: "caffeine" | "alcohol" | "thc" | "supplement" | "water";
  label: string;
  caffeine_mg: number;
  std_drinks: number;
  thc_mg: number;
  water_oz: number;
  note: string | null;
};

const SHEET_LINES: Record<string, string> = {
  caffeine: COPY.caffeine,
  alcohol: COPY.drinks,
  thc: COPY.thc,
  supplement: COPY.supplements,
  water: COPY.water,
};

export default function Today() {
  const [day, setDay] = useState(today());
  const [data, setData] = useState<DayData | null>(null);
  const [options, setOptions] = useState<Option[]>([]);
  const [sheet, setSheet] = useState<null | "drinks" | "supplements" | "water">(null);
  const [showMicros, setShowMicros] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [customOz, setCustomOz] = useState("");
  const [nutrient, setNutrient] = useState<NutrientKey | null>(null);

  const load = useCallback(async (d: string) => {
    try {
      setData(await api<DayData>(`/api/day?day=${d}`));
    } catch {
      /* redirect handled in api() */
    }
  }, []);

  useEffect(() => {
    load(day);
  }, [day, load]);
  useEffect(() => {
    api<Option[]>("/api/quick").then(setOptions).catch(() => {});
  }, []);

  // Mark the shown day as not tracked (or undo). Left out of trends either way.
  async function setPauseDay(paused: boolean) {
    try {
      await api("/api/pause-day", { method: "POST", json: { day, paused } });
      await load(day);
      flash(paused ? "day off, no notes" : "back on the books");
    } catch (e) {
      flash(e instanceof Error ? e.message : "couldn't update");
    }
  }

  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(null), 2000);
  };

  async function quick(opt: Option, water_oz?: number) {
    await api("/api/quick", { method: "POST", json: { option_id: opt.id, day, water_oz } });
    flash(SHEET_LINES[opt.category] ?? "logged");
    load(day);
  }

  async function removeQuick(id: string) {
    await api(`/api/quick?id=${id}`, { method: "DELETE" });
    load(day);
  }
  async function removeFood(id: string) {
    await api(`/api/food?id=${id}`, { method: "DELETE" });
    load(day);
  }

  const t = data?.targets?.values ?? {};
  const totals = data?.totals ?? {};
  const showCal = data?.settings.show_calories ?? true;
  const overall = data ? overallCloseness(totals, t) : null;
  const proteinDone = closeness(totals.protein_g ?? 0, t.protein_g) === 100;
  const isToday = day === today();
  const byCat = (c: Option["category"]) => options.filter((o) => o.category === c);
  const nothingLogged = data && !data.entries.length && !data.quick.length;

  return (
    <main>
      <Headline line={greeting()} kicker={isToday ? prettyDay(day).toLowerCase() : undefined} />

      {/* Week strip */}
      <div className="px-4 mb-4">
        <div className="flex items-center justify-between">
          <button onClick={() => setDay(addDays(day, -7))} className="w-7 text-ink/40" aria-label="Previous week">‹</button>
          {weekOf(day).map((d) => {
            const dd = parseDay(d);
            const sel = d === day;
            const future = d > today();
            return (
              <button
                key={d}
                disabled={future}
                onClick={() => setDay(d)}
                className={`flex flex-col items-center w-10 py-2 rounded-full transition ${sel ? "bg-blue text-white" : future ? "text-ink/25" : ""}`}
              >
                <span className="text-[10px] font-semibold uppercase opacity-70">{dd.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2)}</span>
                <span className="text-base font-semibold">{dd.getDate()}</span>
              </button>
            );
          })}
          <button onClick={() => setDay(addDays(day, 7) > today() ? today() : addDays(day, 7))} className="w-7 text-ink/40" aria-label="Next week">›</button>
        </div>
        {!isToday && <p className="text-center text-sm text-ink/50 mt-1">{prettyDay(day)}</p>}
      </div>

      {data?.paused ? (
        <div className="mx-4 card p-6 text-center">
          <p className="font-serif font-normal text-3xl">{COPY.paused.bold}</p>
          {data.pause_kind === "day" ? (
            <>
              <p className="text-ink/60 mt-1">not tracking {isToday ? "today" : "this day"}. it won&apos;t count in trends.</p>
              <button onClick={() => setPauseDay(false)} className="mt-4 bg-blue text-white rounded-full px-5 py-2 text-sm font-semibold">
                track {isToday ? "today" : "this day"} after all
              </button>
            </>
          ) : (
            <p className="text-ink/60 mt-1">food logging is off. turn it back on in settings.</p>
          )}
        </div>
      ) : (
        <>
          {/* Quick-log tiles */}
          <div className="grid grid-cols-2 gap-3 px-4 mb-4">
            <Link href={isToday ? "/log" : `/log?day=${day}`} className="bg-food text-white rounded-[1.75rem] p-4 h-28 flex flex-col justify-between">
              <TileIcon d="M7 3v8m-3-8v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 2-3 4-3 7h3v11" />
              <span>
                <span className="font-bold text-xl block">Food</span>
                <span className="text-xs text-white/85">
                  {data?.entries.length ?? 0} meal{data?.entries.length === 1 ? "" : "s"} logged
                </span>
              </span>
            </Link>
            <button onClick={() => setSheet("drinks")} className="bg-drinks text-white rounded-[1.75rem] p-4 h-28 flex flex-col justify-between text-left">
              <TileIcon d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3" />
              <span>
                <span className="font-bold text-xl block">Drinks</span>
                <span className="text-xs text-white/85">
                  {Math.round(data?.caffeine_mg ?? 0)} mg caffeine{data?.std_drinks ? ` · ${data.std_drinks} drinks` : ""}
                </span>
              </span>
            </button>
            <button onClick={() => setSheet("supplements")} className="bg-forest text-white rounded-[1.75rem] p-4 h-28 flex flex-col justify-between text-left">
              <TileIcon d="M10.5 4.5a4.95 4.95 0 0 1 7 7l-6 6a4.95 4.95 0 0 1-7-7zM8 9l7 7" />
              <span>
                <span className="font-bold text-xl block">Supplements</span>
                <span className="text-xs text-white/85">{data?.supplements.length ?? 0} taken</span>
              </span>
            </button>
            <button onClick={() => setSheet("water")} className="bg-blue text-white rounded-[1.75rem] p-4 h-28 flex flex-col justify-between text-left">
              <TileIcon d="M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z" />
              <span>
                <span className="font-bold text-xl block">Water</span>
                <span className="text-xs text-white/80">{data?.water_oz ?? 0} oz</span>
              </span>
            </button>
          </div>

          {/* Nutrients */}
          <section className="mx-4 card p-5 space-y-4 mb-4">
            <div className="flex items-baseline justify-between">
              <SectionTitle star>fuel</SectionTitle>
              {overall !== null && !nothingLogged && <span className="text-sm text-ink/60">{Math.round(overall)}% in range</span>}
            </div>
            {proteinDone && <p className="text-sm font-semibold text-forest -mt-2">{COPY.proteinInRange}</p>}
            {data && (data.addon.calories > 0 || data.addon.carbs_g > 0 || data.addon.protein_g > 0) && (
              <p className="text-sm text-ink/70 -mt-2 bg-sky-tint rounded-2xl px-3 py-2">
                {DAY_TYPES.filter((d) => data.dayTypes.includes(d.key)).map((d) => d.label.toLowerCase()).join(" + ")} day: extra fuel{" "}
                {[
                  showCal && data.addon.calories ? `+${data.addon.calories} kcal` : null,
                  data.addon.carbs_g ? `+${data.addon.carbs_g} g carbs` : null,
                  data.addon.protein_g ? `+${data.addon.protein_g} g protein` : null,
                ]
                  .filter(Boolean)
                  .join(", ")}{" "}
                added to today&apos;s targets
              </p>
            )}
            {showCal && <button className="block w-full text-left" onClick={() => setNutrient("calories")}><NutrientBar label="Calories" unit="kcal" value={totals.calories ?? 0} target={t.calories} /></button>}
            <button className="block w-full text-left" onClick={() => setNutrient("protein_g")}><NutrientBar label="Protein" unit="g" value={totals.protein_g ?? 0} target={t.protein_g} /></button>
            <button className="block w-full text-left" onClick={() => setNutrient("carbs_g")}><NutrientBar label="Carbs" unit="g" value={totals.carbs_g ?? 0} target={t.carbs_g} /></button>
            <button className="block w-full text-left" onClick={() => setNutrient("fat_g")}><NutrientBar label="Fat" unit="g" value={totals.fat_g ?? 0} target={t.fat_g} /></button>
            <button className="block w-full text-left" onClick={() => setNutrient("sat_fat_g")}><NutrientBar label="Saturated fat" unit="g" value={totals.sat_fat_g ?? 0} target={t.sat_fat_g} /></button>
            <button className="block w-full text-left" onClick={() => setNutrient("fiber_g")}><NutrientBar label="Fiber" unit="g" value={totals.fiber_g ?? 0} target={t.fiber_g} /></button>
            <div className="pt-4 border-t border-mist">
              <MacroDonut totals={totals} targets={data?.targets?.base} />
            </div>
            <p className="text-[11px] text-ink/40 -mb-2">tap any nutrient to see what added to it</p>
            <button onClick={() => setShowMicros(!showMicros)} className="text-sm font-semibold text-blue">
              {showMicros ? "hide" : "show"} heart health + micros
            </button>
            {showMicros && (
              <div className="grid grid-cols-1 gap-y-1 text-sm">
                {NUTRIENTS.filter((n) => n.group !== "macro" && n.key !== "sat_fat_g").map((n) => {
                  const ref = REFERENCE[n.key];
                  const v = totals[n.key] ?? 0;
                  return (
                    <button key={n.key} onClick={() => setNutrient(n.key)} className="border-b border-mist py-2 text-left">
                      <span className="flex justify-between">
                        <span className="text-ink/70">{n.label}</span>
                        <span className="font-medium">
                          {round(v, n.unit)}
                          {ref && (
                            <span className="text-ink/45 font-normal">
                              {" "}/ {ref.kind === "limit" ? "up to " : ""}
                              {ref.amount.toLocaleString()}
                            </span>
                          )}{" "}
                          {n.unit}
                          {ref && ref.kind === "about" && <span className="text-ink/45 font-normal"> · {Math.round((v / ref.amount) * 100)}%</span>}
                        </span>
                      </span>
                      {ref && (
                        <span className="block h-1.5 bg-mist rounded-full mt-1.5 overflow-hidden">
                          <span className="block h-full bg-sky rounded-full" style={{ width: `${Math.min(100, (v / ref.amount) * 100)}%` }} />
                        </span>
                      )}
                      {ref?.note && <span className="block text-[11px] text-ink/40 mt-1">{ref.note}</span>}
                    </button>
                  );
                })}
                {(data?.thc_mg ?? 0) > 0 && (
                  <div className="flex justify-between border-b border-mist py-1">
                    <span className="text-ink/60">THC</span>
                    <span className="font-medium">{data?.thc_mg} mg</span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Apple Health (info only). Today shows last night's sleep + yesterday's activity,
              since each day's numbers arrive the next morning. */}
          {(() => {
            const act = isToday ? data?.healthPrev : data?.health;
            const sleep = data?.health?.sleep_min ?? null;
            if (!act && sleep === null) return null;
            const stats = [
              { label: isToday ? "sleep last night" : "sleep", value: sleep !== null ? `${Math.floor(sleep / 60)}h ${Math.round(sleep % 60)}m` : null },
              { label: "steps", value: act?.steps != null ? Math.round(act.steps).toLocaleString() : null },
              { label: "distance", value: act?.distance_mi != null ? `${act.distance_mi.toFixed(1)} mi` : null },
              { label: "resting HR", value: act?.resting_hr != null ? `${Math.round(act.resting_hr)} bpm` : null },
              { label: "HRV", value: act?.hrv_ms != null ? `${Math.round(act.hrv_ms)} ms` : null },
              ...(showCal
                ? [
                    { label: "active energy", value: act?.active_kcal != null ? `${Math.round(act.active_kcal)} kcal` : null },
                    { label: "resting energy", value: act?.resting_kcal != null ? `${Math.round(act.resting_kcal)} kcal` : null },
                  ]
                : []),
            ].filter((x) => x.value !== null);
            return (
              <section className="mx-4 card p-5 mb-4">
                <h2 className="font-serif font-normal text-[1.6rem] leading-tight">body stats</h2>
                <p className="text-xs text-ink/50 mb-3">{isToday ? "yesterday + last night" : "this day"}</p>
                <div className="grid grid-cols-3 gap-3 text-center">
                  {stats.map((x) => (
                    <div key={x.label} className="bg-cream rounded-2xl py-3">
                      <p className="font-bold">{x.value}</p>
                      <p className="text-[11px] text-ink/50">{x.label}</p>
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}

          {/* Log for the day */}
          <section className="mx-4 card p-5">
            <h2 className="font-serif font-normal text-[1.6rem] leading-tight mb-3">the log</h2>
            {nothingLogged && <p className="text-sm text-ink/50">{COPY.empty}</p>}
            <ul className="divide-y divide-mist">
              {data?.entries.map((e: DayData["entries"][number]) => (
                <li key={e.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium leading-tight">{(e.items as { name: string }[]).map((i) => i.name).join(", ")}</p>
                    <p className="text-xs text-ink/50">
                      {new Date(e.logged_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                      {showCal && ` · ${round(e.totals.calories, "kcal")} kcal`} · P {round(e.totals.protein_g, "g")}
                    </p>
                  </div>
                  <button onClick={() => removeFood(e.id)} className="text-ink/30 text-sm px-2" aria-label="Delete">✕</button>
                </li>
              ))}
              {data?.quick.map((q: DayData["quick"][number]) => (
                <li key={q.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium leading-tight">{q.label}</p>
                    <p className="text-xs text-ink/50">
                      {new Date(q.logged_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · {q.category}
                      {q.category === "water" && ` · ${q.water_oz} oz`}
                    </p>
                  </div>
                  <button onClick={() => removeQuick(q.id)} className="text-ink/30 text-sm px-2" aria-label="Delete">✕</button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {data && !data.paused && (
        <div className="text-center mt-2 mb-6">
          <button onClick={() => setPauseDay(true)} className="text-sm text-ink/55 underline underline-offset-4">
            not tracking {isToday ? "today" : "this day"}? mark it off
          </button>
        </div>
      )}

      <Sheet open={sheet === "drinks"} onClose={() => setSheet(null)} title="drinks">
        {(["caffeine", "alcohol", "thc"] as const).map((cat) => (
          <div key={cat} className="mb-5">
            <p className="text-xs font-semibold uppercase text-ink/50 mb-2">{cat === "thc" ? "thc (5 mg gummy)" : cat}</p>
            <div className="flex flex-wrap gap-2">
              {byCat(cat).map((o) => (
                <button key={o.id} onClick={() => quick(o)} className="bg-white rounded-full px-4 py-2.5 text-sm font-medium active:bg-sky-tint">
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </Sheet>

      <Sheet open={sheet === "supplements"} onClose={() => setSheet(null)} title="supplements">
        <div className="space-y-2">
          {byCat("supplement").map((o) => {
            const taken = data?.supplements.includes(o.label);
            return (
              <button key={o.id} onClick={() => quick(o)} className="w-full bg-white rounded-2xl px-4 py-3 flex items-center justify-between text-left">
                <span className="font-medium">{o.label}</span>
                {taken ? <span className="text-forest text-sm font-semibold">taken ✓</span> : <span className="text-ink/30">+</span>}
              </button>
            );
          })}
        </div>
      </Sheet>

      <Sheet open={sheet === "water"} onClose={() => setSheet(null)} title="water">
        <div className="flex flex-wrap gap-2 mb-4">
          {byCat("water").map((o) => (
            <button key={o.id} onClick={() => quick(o)} className="bg-white rounded-full px-4 py-2.5 text-sm font-medium">
              {o.label} ({o.water_oz} oz)
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const oz = Number(customOz);
            const glass = byCat("water")[0];
            if (glass && oz > 0) {
              quick(glass, oz);
              setCustomOz("");
            }
          }}
          className="flex gap-2"
        >
          <input value={customOz} onChange={(e) => setCustomOz(e.target.value)} inputMode="decimal" placeholder="custom oz" className="flex-1 min-w-0 bg-white rounded-full px-4 py-2.5" />
          <button className="bg-blue text-white rounded-full px-5 font-semibold">add</button>
        </form>

        {data && (
          <div className="mt-6">
            <p className="font-semibold">
              {data.water_oz} oz {isToday ? "today" : "this day"}
            </p>
            {(data.water_breakdown.drinks > 0 || data.water_breakdown.food > 0) && (
              <p className="text-xs text-ink/55 mt-0.5">
                {data.water_breakdown.plain} oz water
                {data.water_breakdown.drinks > 0 && ` + ${data.water_breakdown.drinks} oz coffee & tea`}
                {data.water_breakdown.food > 0 && ` + ${data.water_breakdown.food} oz drinks from your food log`}
              </p>
            )}
            <ul className="mt-3 space-y-2">
              {data.quick
                .filter((q: DayData["quick"][number]) => Number(q.water_oz) > 0 && q.category !== "alcohol")
                .map((q: DayData["quick"][number]) => (
                  <li key={q.id} className="bg-white rounded-2xl px-4 py-3 flex items-center justify-between">
                    <span>
                      <span className="font-medium">{q.category === "water" ? `Water · ${Number(q.water_oz)} oz` : `${q.label} · ${Number(q.water_oz)} oz`}</span>
                      <span className="block text-xs text-ink/50">
                        {new Date(q.logged_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                      </span>
                    </span>
                    <button onClick={() => removeQuick(q.id)} className="text-ink/45 text-sm px-2 py-1" aria-label={`Remove ${q.label}`}>
                      remove
                    </button>
                  </li>
                ))}
            </ul>
            {data.water_breakdown.food > 0 && <p className="text-[11px] text-ink/40 mt-2">drinks from your food log can be removed from &quot;the log&quot; on Today.</p>}
          </div>
        )}
      </Sheet>

      <Sheet open={!!nutrient} onClose={() => setNutrient(null)} title={(NUTRIENTS.find((n) => n.key === nutrient)?.label ?? "").toLowerCase()}>
        {nutrient && data && <Contributors k={nutrient} data={data} />}
      </Sheet>

      <Toast text={toast} />
    </main>
  );
}

function TileIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

// Every food item and quick log that added to one nutrient today, biggest first.
function Contributors({ k, data }: { k: NutrientKey; data: DayData }) {
  const n = NUTRIENTS.find((x) => x.key === k)!;
  const rows: { name: string; detail: string; amount: number }[] = [];
  for (const e of data.entries as { logged_at: string; items: { name: string; portion: string; nutrients: Nutrients }[] }[]) {
    const time = new Date(e.logged_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    for (const it of e.items) {
      const v = it.nutrients?.[k];
      if (typeof v === "number" && v > 0) rows.push({ name: it.name, detail: [it.portion, time].filter(Boolean).join(" · "), amount: v });
    }
  }
  for (const q of data.quick as { label: string; category: string; logged_at: string; nutrients: Nutrients }[]) {
    const v = q.nutrients?.[k];
    if (typeof v === "number" && v > 0)
      rows.push({ name: q.label, detail: `${q.category} · ${new Date(q.logged_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`, amount: v });
  }
  rows.sort((a, b) => b.amount - a.amount);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  if (!rows.length) return <p className="text-sm text-ink/50">nothing logged with {n.label.toLowerCase()} yet today.</p>;
  return (
    <div>
      <p className="text-sm text-ink/60 mb-3">
        total <b className="text-ink">{round(total, n.unit)} {n.unit}</b> from {rows.length} item{rows.length === 1 ? "" : "s"}
      </p>
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="bg-white rounded-2xl px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold leading-tight">{r.name}</span>
              <span className="font-semibold shrink-0">
                {round(r.amount, n.unit)} {n.unit}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 mt-1.5">
              <span className="text-xs text-ink/50 truncate">{r.detail}</span>
              <span className="text-xs text-ink/50 shrink-0">{Math.round((r.amount / total) * 100)}%</span>
            </div>
            <div className="h-1.5 bg-mist rounded-full mt-2 overflow-hidden">
              <div className="h-full bg-blue rounded-full" style={{ width: `${(r.amount / total) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
