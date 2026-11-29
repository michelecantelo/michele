"use client";

import { useCallback, useEffect, useState } from "react";
import { Headline, Sheet, Toast, api } from "@/components/ui";
import { COPY } from "@/lib/copy";
import { today, parseDay, prettyDay } from "@/lib/day";
import { calendarWindow, WEEKDAYS } from "@/lib/calendar";

type Hobby = { id: string; name: string; color: string; slot: number };
type Log = { hobby_id: string; day: string };

// Only the app's own colors, so hobbies match everything else.
const PALETTE = ["#1A4395", "#2E9BE6", "#FFD25E", "#E8402A", "#0E8A45", "#FF7A1A", "#3CC060", "#172356"];

export default function HobbiesPage() {
  const [page, setPage] = useState(0);
  const [hobbies, setHobbies] = useState<Hobby[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const win = calendarWindow(page);
  const t = today();

  const load = useCallback(async () => {
    const w = calendarWindow(page);
    const r = await api<{ hobbies: Hobby[]; logs: Log[] }>(`/api/hobbies?from=${w.from}&to=${w.to}`).catch(() => null);
    if (r) {
      setHobbies(r.hobbies);
      setLogs(r.logs);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const on = (hid: string, d: string) => logs.some((l) => l.hobby_id === hid && l.day === d);

  async function toggle(h: Hobby, d: string) {
    const was = on(h.id, d);
    setLogs((ls) => (was ? ls.filter((l) => !(l.hobby_id === h.id && l.day === d)) : [...ls, { hobby_id: h.id, day: d }])); // instant feel
    try {
      await api("/api/hobbies", { method: "POST", json: { hobby_id: h.id, day: d } });
    } catch {
      load();
    }
  }

  async function saveHobby(h: Hobby, patch: Partial<Hobby>) {
    await api("/api/hobbies", { method: "PATCH", json: { id: h.id, ...patch } });
    load();
  }

  async function replaceHobby(h: Hobby) {
    const name = prompt(`replace "${h.name}" with a new hobby (its history is kept):`);
    if (!name?.trim()) return;
    await api("/api/hobbies", { method: "PATCH", json: { id: h.id, replaceWith: name.trim() } });
    setToast("swapped. old history is saved");
    setTimeout(() => setToast(null), 2000);
    load();
  }

  const slots = [1, 2, 3, 4, 5, 6].map((s) => hobbies.find((h) => h.slot === s));
  const counts = hobbies.map((h) => ({ h, n: logs.filter((l) => l.hobby_id === h.id && l.day <= t).length }));

  return (
    <main>
      <Headline line={COPY.hobbies} kicker="no goals, just vibes" />

      <section className="mx-4 card p-5">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => setPage(page + 1)} className="w-10 h-10 rounded-full bg-cream grid place-items-center" aria-label="Earlier weeks">
            ‹
          </button>
          <p className="font-semibold text-sm">{win.label}</p>
          <button
            onClick={() => setPage(Math.max(0, page - 1))}
            disabled={page === 0}
            className="w-10 h-10 rounded-full bg-cream grid place-items-center disabled:opacity-30"
            aria-label="Later weeks"
          >
            ›
          </button>
        </div>

        <div className="grid grid-cols-7 gap-y-2 justify-items-center">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="text-[11px] font-semibold text-ink/45">
              {d}
            </span>
          ))}
          {win.days.map((d) => {
            const future = d > t;
            const any = hobbies.some((h) => on(h.id, d));
            return (
              <button
                key={d}
                disabled={future}
                onClick={() => setOpenDay(d)}
                aria-label={`${prettyDay(d)}: ${hobbies.filter((h) => on(h.id, d)).map((h) => h.name).join(", ") || "nothing logged"}`}
                className={`relative w-11 h-11 rounded-full grid place-items-center ${d === t ? "ring-2 ring-ink" : ""} ${
                  future ? "bg-mist/50" : any ? "bg-white shadow-sm" : "bg-mist"
                }`}
              >
                {any ? (
                  <span className="grid grid-cols-3 gap-[3px]">
                    {slots.map((h, i) => (
                      <span key={i} className="w-[7px] h-[7px] rounded-full" style={{ background: h && on(h.id, d) ? h.color : "transparent" }} />
                    ))}
                  </span>
                ) : (
                  <span className={`text-sm font-semibold ${future ? "text-ink/25" : "text-ink/60"}`}>{parseDay(d).getDate()}</span>
                )}
              </button>
            );
          })}
        </div>

        <ul className="grid grid-cols-2 gap-x-4 gap-y-2 mt-5 text-sm">
          {counts.map(({ h, n }) => (
            <li key={h.id} className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ background: h.color }} />
              <span className="truncate">{h.name}</span>
              <span className="text-ink/40 text-xs ml-auto">{n}</span>
            </li>
          ))}
        </ul>
        <button onClick={() => setEditing(true)} className="mt-4 text-sm font-semibold text-blue">
          edit hobbies
        </button>
      </section>

      <Sheet open={!!openDay} onClose={() => setOpenDay(null)} title={openDay ? prettyDay(openDay).toLowerCase() : ""}>
        <div className="grid grid-cols-2 gap-2">
          {openDay &&
            hobbies.map((h) => {
              const lit = on(h.id, openDay);
              return (
                <button
                  key={h.id}
                  onClick={() => toggle(h, openDay)}
                  aria-pressed={lit}
                  className="rounded-2xl px-4 py-4 text-left font-semibold transition"
                  style={{ background: lit ? h.color : "#FFFFFF", color: lit ? "#FFFFFF" : "#111111" }}
                >
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full ring-2 ring-white/70" style={{ background: lit ? "#FFFFFF" : h.color }} />
                    {h.name}
                  </span>
                </button>
              );
            })}
        </div>
        <p className="text-xs text-ink/40 mt-4">tap to log, tap again to undo.</p>
      </Sheet>

      <Sheet open={editing} onClose={() => setEditing(false)} title="edit hobbies">
        <ul className="space-y-3">
          {hobbies.map((h) => (
            <li key={h.id} className="bg-white rounded-2xl p-4">
              <input
                defaultValue={h.name}
                onBlur={(e) => e.target.value.trim() && e.target.value !== h.name && saveHobby(h, { name: e.target.value })}
                className="w-full bg-cream rounded-xl px-3 py-2 font-semibold"
                aria-label={`Rename ${h.name}`}
              />
              <div className="flex flex-wrap gap-2 mt-3">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    onClick={() => saveHobby(h, { color: c })}
                    aria-label={`Color ${c}`}
                    className={`w-8 h-8 rounded-full ${h.color.toLowerCase() === c.toLowerCase() ? "ring-2 ring-offset-2 ring-ink" : ""}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
              <button onClick={() => replaceHobby(h)} className="mt-3 text-xs text-ink/50">
                swap for a new hobby (keeps this one&apos;s history)
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
      <Toast text={toast} />
    </main>
  );
}
