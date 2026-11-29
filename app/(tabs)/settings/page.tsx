"use client";

import { useEffect, useState } from "react";
import { Headline, Toast, api } from "@/components/ui";
import { COPY } from "@/lib/copy";
import { today, addDays, prettyDay } from "@/lib/day";
import { NUTRIENTS, NutrientKey, Targets } from "@/lib/nutrients";
import type { Settings } from "@/lib/data";
import { DAY_TYPES, Addons } from "@/lib/activity";

type TargetRow = { id: string; effective_from: string; values: Targets; day_type_addons: Addons };
type Usual = { id: string; name: string; times_logged: number };

const TARGET_FIELDS: { key: NutrientKey; mode: "range" | "limit" }[] = [
  { key: "calories", mode: "range" },
  { key: "protein_g", mode: "range" },
  { key: "carbs_g", mode: "range" },
  { key: "fat_g", mode: "range" },
  { key: "sat_fat_g", mode: "limit" },
  { key: "fiber_g", mode: "range" },
];

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [history, setHistory] = useState<TargetRow[]>([]);
  const [draft, setDraft] = useState<Record<string, { min?: string; max?: string }>>({});
  const [addons, setAddons] = useState<Record<string, { calories?: string; carbs_g?: string; protein_g?: string }>>({});
  const [usuals, setUsuals] = useState<Usual[]>([]);
  const [pantry, setPantry] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");

  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(null), 2000);
  };

  async function loadTargets() {
    const rows = await api<TargetRow[]>("/api/targets");
    setHistory(rows);
    const current = rows.find((r) => r.effective_from <= today()) ?? rows[0];
    const d: Record<string, { min?: string; max?: string }> = {};
    for (const f of TARGET_FIELDS) {
      const v = current?.values[f.key];
      d[f.key] = { min: v?.min?.toString() ?? "", max: v?.max?.toString() ?? "" };
    }
    setDraft(d);
    const a: Record<string, { calories?: string; carbs_g?: string; protein_g?: string }> = {};
    for (const t of DAY_TYPES) {
      const v = current?.day_type_addons?.[t.key];
      a[t.key] = { calories: v?.calories?.toString() ?? "", carbs_g: v?.carbs_g?.toString() ?? "", protein_g: v?.protein_g?.toString() ?? "" };
    }
    setAddons(a);
  }

  useEffect(() => {
    api<Settings>("/api/settings")
      .then((s) => {
        setSettings(s);
        setPantry(s.pantry);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : String(e)));
    api<Usual[]>("/api/usuals").then(setUsuals).catch(() => {});
    loadTargets().catch(() => {});
  }, []);

  async function saveSettings(patch: Partial<Settings>) {
    const s = await api<Settings>("/api/settings", { method: "POST", json: patch });
    setSettings(s);
    flash("saved");
  }

  async function saveTargets(start: "today" | "tomorrow") {
    try {
      await api("/api/targets", {
        method: "POST",
        json: {
          values: draft,
          day_type_addons: Object.fromEntries(
            Object.entries(addons)
              .map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([, n]) => n !== "" && Number(n) > 0).map(([f, n]) => [f, Number(n)]))])
              .filter(([, v]) => Object.keys(v as object).length),
          ),
          today: today(),
          effective_from: start === "today" ? today() : addDays(today(), 1),
        },
      });
      flash(start === "today" ? "new targets start today" : "new targets start tomorrow");
      loadTargets();
    } catch (e) {
      flash(e instanceof Error ? e.message : "couldn't save");
    }
  }

  async function renameUsual(u: Usual) {
    const name = prompt("rename usual", u.name);
    if (!name || name === u.name) return;
    await api("/api/usuals", { method: "PATCH", json: { id: u.id, name } });
    setUsuals((l) => l.map((x) => (x.id === u.id ? { ...x, name } : x)));
  }
  async function deleteUsual(u: Usual) {
    if (!confirm(`delete "${u.name}"?`)) return;
    await api(`/api/usuals?id=${u.id}`, { method: "DELETE" });
    setUsuals((l) => l.filter((x) => x.id !== u.id));
  }

  // If settings can't load (e.g. database trouble), still show diagnostics so the problem can be found.
  if (!settings)
    return (
      <main className="space-y-4">
        <Headline line={COPY.settings} />
        {loadError && <p className="mx-6 text-sm text-ink/60">couldn&apos;t load settings: {loadError}</p>}
        <Diagnostics />
      </main>
    );
  const paused = !!(settings.pause_from && settings.pause_to);

  return (
    <main className="space-y-4">
      <Headline line={COPY.settings} />

      <section className="mx-4 card p-5">
        <h2 className="font-serif font-normal text-[1.6rem] leading-tight mb-1">targets</h2>
        <p className="text-sm text-ink/50 mb-4">changes never apply to past days.</p>
        <div className="space-y-3">
          {TARGET_FIELDS.map((f) => {
            const n = NUTRIENTS.find((x) => x.key === f.key)!;
            const v = draft[f.key] ?? {};
            const set = (part: "min" | "max", val: string) => setDraft((d) => ({ ...d, [f.key]: { ...d[f.key], [part]: val } }));
            return (
              <div key={f.key} className="flex items-center gap-2">
                <span className="flex-1 text-sm font-medium">
                  {n.label} <span className="text-ink/40">({n.unit})</span>
                </span>
                {f.mode === "range" && (
                  <>
                    <input value={v.min ?? ""} onChange={(e) => set("min", e.target.value)} inputMode="decimal" placeholder="min" className="w-20 bg-cream rounded-xl px-3 py-2 text-center" />
                    <span className="text-ink/30">–</span>
                  </>
                )}
                <input value={v.max ?? ""} onChange={(e) => set("max", e.target.value)} inputMode="decimal" placeholder={f.mode === "limit" ? "up to" : "max"} className="w-20 bg-cream rounded-xl px-3 py-2 text-center" />
              </div>
            );
          })}
        </div>
        <details className="mt-5">
          <summary className="text-sm font-semibold text-blue">workout fuel add-ons</summary>
          <p className="text-xs text-ink/50 mt-2 mb-3">extra fuel added to a day&apos;s targets based on that day&apos;s strava workouts. blank = no change. biggest add-on wins on multi-workout days.</p>
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_4rem_4rem_4rem] gap-2 text-[11px] text-ink/45 font-semibold">
              <span />
              <span className="text-center">kcal</span>
              <span className="text-center">carbs g</span>
              <span className="text-center">protein g</span>
            </div>
            {DAY_TYPES.filter((d) => d.key !== "rest").map((d) => (
              <div key={d.key} className="grid grid-cols-[1fr_4rem_4rem_4rem] gap-2 items-center">
                <span className="text-sm">{d.label}</span>
                {(["calories", "carbs_g", "protein_g"] as const).map((f) => (
                  <input
                    key={f}
                    inputMode="decimal"
                    value={addons[d.key]?.[f] ?? ""}
                    onChange={(e) => setAddons((a) => ({ ...a, [d.key]: { ...a[d.key], [f]: e.target.value } }))}
                    className="w-full bg-cream rounded-xl px-2 py-2 text-center text-sm"
                    aria-label={`${d.label} extra ${f}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </details>
        <div className="flex gap-2 mt-5">
          <button onClick={() => saveTargets("today")} className="flex-1 bg-blue text-white rounded-full py-3 text-sm font-semibold">
            start today
          </button>
          <button onClick={() => saveTargets("tomorrow")} className="flex-1 bg-sky-tint rounded-full py-3 text-sm font-semibold">
            start tomorrow
          </button>
        </div>
        {history.length > 0 && (
          <details className="mt-4">
            <summary className="text-sm font-semibold text-blue">target history</summary>
            <ul className="mt-2 space-y-1 text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex justify-between border-b border-mist py-1.5">
                  <span>{h.effective_from > today() ? "starts " : "from "}{prettyDay(h.effective_from)}</span>
                  <span className="text-ink/50">
                    P {h.values.protein_g?.min}–{h.values.protein_g?.max} · sat ≤ {h.values.sat_fat_g?.max ?? "-"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="mx-4 card p-5 space-y-3">
        <h2 className="font-serif font-normal text-[1.6rem] leading-tight">display</h2>
        <Toggle label="show calories" checked={settings.show_calories} onChange={(v) => saveSettings({ show_calories: v })} />
      </section>

      <section className="mx-4 card p-5">
        <h2 className="font-serif font-normal text-[1.6rem] leading-tight mb-1">my pantry</h2>
        <p className="text-sm text-ink/50 mb-3">the food chat reads this every time. one item per line, most common first.</p>
        <textarea
          value={pantry}
          onChange={(e) => setPantry(e.target.value)}
          rows={7}
          placeholder={"milk: oat (Oatly) usually, sometimes almond\npasta: Banza chickpea, or Barilla GF\nbread: Schar GF\nI cook with olive oil, not butter"}
          className="w-full bg-cream rounded-2xl p-4 text-sm leading-relaxed"
        />
        <button onClick={() => saveSettings({ pantry })} className="mt-2 bg-blue text-white rounded-full px-5 py-2.5 text-sm font-semibold">
          save pantry
        </button>
      </section>

      <section className="mx-4 card p-5">
        <h2 className="font-serif font-normal text-[1.6rem] leading-tight mb-3">usuals</h2>
        {!usuals.length && <p className="text-sm text-ink/50">none yet</p>}
        <ul className="divide-y divide-mist">
          {usuals.map((u) => (
            <li key={u.id} className="py-2.5 flex items-center justify-between">
              <button onClick={() => renameUsual(u)} className="text-left">
                <span className="font-medium">{u.name}</span>
                <span className="text-xs text-ink/40 ml-2">logged {u.times_logged}×</span>
              </button>
              <button onClick={() => deleteUsual(u)} className="text-ink/30 px-2" aria-label="Delete">✕</button>
            </li>
          ))}
        </ul>
      </section>

      <PauseSection paused={paused} settings={settings} onSave={saveSettings} />

      <Diagnostics />

      <VersionInfo />
      <Toast text={toast} />
    </main>
  );
}

function PauseSection({ paused, settings, onSave }: { paused: boolean; settings: Settings; onSave: (p: Partial<Settings>) => void }) {
  const [from, setFrom] = useState(settings.pause_from ?? today());
  const [to, setTo] = useState(settings.pause_to ?? addDays(today(), 3));
  return (
    <section className="mx-4 card p-5">
      <h2 className="font-serif font-normal text-[1.6rem] leading-tight mb-1">{COPY.paused.bold}</h2>
      <p className="text-sm text-ink/50 mb-3">turns food logging off for a stretch. no prompts, no blank-day guilt.</p>
      {paused ? (
        <div className="flex items-center justify-between">
          <span className="text-sm">
            paused {prettyDay(settings.pause_from!)} to {prettyDay(settings.pause_to!)}
          </span>
          <button onClick={() => onSave({ pause_from: null, pause_to: null })} className="bg-blue text-white rounded-full px-4 py-2 text-sm font-semibold">
            unpause
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 flex-wrap">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="bg-cream rounded-xl px-3 py-2" />
          <span className="text-ink/40">to</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="bg-cream rounded-xl px-3 py-2" />
          <button onClick={() => onSave({ pause_from: from, pause_to: to })} className="bg-sky-tint rounded-full px-4 py-2 text-sm font-semibold">
            pause
          </button>
        </div>
      )}
    </section>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between">
      <span className="text-sm font-medium">{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`w-12 h-7 rounded-full p-1 transition ${checked ? "bg-blue" : "bg-mist"}`}
        aria-pressed={checked}
      >
        <span className={`block w-5 h-5 rounded-full bg-white transition ${checked ? "translate-x-5" : ""}`} />
      </button>
    </label>
  );
}

type Check = { name: string; ok: boolean; detail: string };
type ErrRow = { id: number; at: string; source: string; where_: string | null; message: string; detail: string | null };

function Diagnostics() {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [errors, setErrors] = useState<ErrRow[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  async function run() {
    setBusy(true);
    try {
      const [d, l] = await Promise.all([
        api<{ checks: Check[] }>("/api/diag"),
        api<{ rows: ErrRow[]; note?: string }>("/api/log"),
      ]);
      setChecks(d.checks);
      setErrors(l.rows);
      setNote(l.note ?? "");
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const failing = checks?.filter((c) => !c.ok) ?? [];
  return (
    <section className="mx-4 card p-5">
      <h2 className="font-serif font-normal text-[1.6rem] leading-tight mb-1">diagnostics</h2>
      <p className="text-sm text-ink/50 mb-3">checks every connection and shows recent errors. screenshot this for Claude if something&apos;s off.</p>
      <button onClick={run} disabled={busy} className="bg-blue text-white rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-50">
        {busy ? "checking…" : "run checks"}
      </button>
      {checks && (
        <>
          <p className="mt-4 text-sm font-semibold">{failing.length ? `${failing.length} problem${failing.length > 1 ? "s" : ""} found` : "all good ✓"}</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {checks.map((c) => (
              <li key={c.name} className="flex gap-2">
                <span className={c.ok ? "text-forest" : "text-tangerine"}>{c.ok ? "✓" : "✗"}</span>
                <span>
                  <span className="font-medium">{c.name}</span> <span className="text-ink/50 break-words">{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {note && <p className="mt-3 text-xs text-ink/50">{note}</p>}
      {checks && (
        <div className="mt-5">
          <p className="text-sm font-semibold mb-2">recent errors</p>
          {!errors.length && <p className="text-sm text-ink/50">none logged</p>}
          <ul className="space-y-2">
            {errors.map((e) => (
              <li key={e.id} className="bg-cream rounded-2xl p-3 text-xs">
                <button className="text-left w-full" onClick={() => setOpen(open === e.id ? null : e.id)}>
                  <p className="text-ink/50">
                    {new Date(e.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {e.source} · {e.where_}
                  </p>
                  <p className="font-medium break-words mt-0.5">{e.message}</p>
                </button>
                {open === e.id && e.detail && <pre className="mt-2 whitespace-pre-wrap break-words text-[10px] text-ink/60">{e.detail}</pre>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function VersionInfo() {
  const built = process.env.NEXT_PUBLIC_APP_BUILT_AT;
  return (
    <div className="px-6 pb-4 text-xs text-ink/40 space-y-0.5">
      <p>
        michele app · version <span className="font-mono">{process.env.NEXT_PUBLIC_APP_VERSION}</span>
      </p>
      <p>latest change: {process.env.NEXT_PUBLIC_APP_CHANGE}</p>
      {built && (
        <p>
          deployed {new Date(built).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
        </p>
      )}
    </div>
  );
}
