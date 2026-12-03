"use client";

import { useCallback, useEffect, useState } from "react";
import { Headline, SectionTitle, Sheet, Toast, api } from "@/components/ui";
import { ActivityIcon } from "@/components/ActivityIcon";
import { QuarterStats } from "@/components/QuarterStats";
import { COPY } from "@/lib/copy";
import { today, parseDay, prettyDay } from "@/lib/day";
import { calendarWindow, WEEKDAYS } from "@/lib/calendar";
import { DayActivity, KINDS, KIND_STYLE, fmtDuration, fmtMiles, summarizeDay } from "@/lib/activity";

type Act = DayActivity & { day: string; start_time: string };
type Status = { configured: boolean; connected: boolean; last_sync_at: string | null };

const STRAVA_MSG: Record<string, string> = {
  connected: "strava connected. LFG",
  cancelled: "strava connection cancelled",
  "needs-activity-access": "please allow activity access on the strava screen",
  error: "strava had a hiccup, check settings > diagnostics",
};

export default function ActivityPage() {
  const [page, setPage] = useState(0);
  const [acts, setActs] = useState<Act[]>([]);
  const [status, setStatus] = useState<Status | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const win = calendarWindow(page);

  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(null), 2600);
  };

  const load = useCallback(async () => {
    const w = calendarWindow(page);
    setActs(await api<Act[]>(`/api/activities?from=${w.from}&to=${w.to}`).catch(() => []));
  }, [page]);

  async function sync(force = false) {
    setSyncing(true);
    try {
      const s = await api<Status & { synced: number }>("/api/strava/sync", { method: "POST", json: { force } });
      setStatus(s);
      await load();
      setRefreshKey((k) => k + 1);
      if (force) flash(s.synced ? `synced ${s.synced} activit${s.synced === 1 ? "y" : "ies"}` : "all caught up");
    } catch (e) {
      flash(e instanceof Error ? e.message : "sync failed");
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("strava");
    if (q && STRAVA_MSG[q]) {
      flash(STRAVA_MSG[q]);
      window.history.replaceState(null, "", "/activity");
    }
    api<Status>("/api/strava/sync").then((s) => {
      setStatus(s);
      if (s.connected) sync();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function retag(a: Act, kind: string) {
    await api("/api/activities", { method: "PATCH", json: { strava_id: a.strava_id, manual_type: kind || null } });
    load();
    setRefreshKey((k) => k + 1);
  }

  const byDay = new Map<string, Act[]>();
  for (const a of acts) byDay.set(a.day, [...(byDay.get(a.day) ?? []), a]);
  const t = today();
  const activeDays = win.days.filter((d) => byDay.has(d) && d <= t).length;
  const open = openDay ? byDay.get(openDay) ?? [] : [];

  return (
    <main>
      <Headline line={COPY.activity} kicker="your last 7 weeks" />

      {status && !status.connected && (
        <section className="mx-4 card p-5 mb-4">
          <SectionTitle>connect strava</SectionTitle>
          {status.configured ? (
            <>
              <p className="text-sm text-ink/60 mt-1 mb-4">pulls your workouts in automatically, including the last 45 days.</p>
              <a href="/api/strava/connect" className="inline-block bg-tangerine text-ink rounded-full px-5 py-3 text-sm font-bold">
                connect strava
              </a>
            </>
          ) : (
            <p className="text-sm text-ink/60 mt-1">
              almost there: add STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET in Vercel, redeploy, then come back here.
            </p>
          )}
        </section>
      )}

      <section className="mx-4 card p-5">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => setPage(page + 1)} className="w-10 h-10 rounded-full bg-cream grid place-items-center" aria-label="Earlier weeks">
            ‹
          </button>
          <div className="text-center">
            <p className="font-semibold text-sm">{win.label}</p>
            <p className="text-xs text-ink/50">
              {activeDays} active day{activeDays === 1 ? "" : "s"}
            </p>
          </div>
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
            const list = byDay.get(d) ?? [];
            const s = summarizeDay(list);
            const isToday = d === t;
            const future = d > t;
            const date = parseDay(d).getDate();
            return (
              <button
                key={d}
                disabled={future}
                onClick={() => setOpenDay(d)}
                aria-label={`${prettyDay(d)}${list.length ? `, ${list.length} activities` : ""}`}
                style={s.main ? { background: KIND_STYLE[s.main].bg, color: KIND_STYLE[s.main].fg } : undefined}
                className={`relative w-11 h-11 rounded-full grid place-items-center text-sm font-semibold transition ${
                  s.main ? "" : isToday ? "bg-white ring-2 ring-ink" : future ? "bg-mist/50 text-ink/25" : "bg-mist text-ink/70"
                } ${isToday && s.main ? "ring-2 ring-offset-2 ring-ink" : ""}`}
              >
                {s.main ? <ActivityIcon kind={s.main} type={s.mainType} size={20} /> : date}
                {s.walkBadge && !s.second && <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-tangerine ring-2 ring-white" />}
                {s.second && (
                  <span
                    className="absolute -top-1 -right-1 w-5 h-5 rounded-full grid place-items-center ring-2 ring-white"
                    style={{ background: KIND_STYLE[s.second].bg, color: KIND_STYLE[s.second].fg }}
                  >
                    <ActivityIcon kind={s.second} type={s.secondType} size={11} />
                  </span>
                )}
                {s.walkBadge && s.second && <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-tangerine ring-2 ring-white" />}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-5 text-xs text-ink/60">
          {KINDS.filter((k) => k.key !== "other").map((k) => (
            <span key={k.key} className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-full grid place-items-center" style={{ background: KIND_STYLE[k.key].bg, color: KIND_STYLE[k.key].fg }}>
                <ActivityIcon kind={k.key} size={13} />
              </span>
              {k.label}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-tangerine" /> + walk
          </span>
        </div>

        {status?.connected && (
          <button onClick={() => sync(true)} disabled={syncing} className="mt-4 text-sm font-semibold text-blue disabled:opacity-50">
            {syncing ? "syncing…" : "sync now"}
          </button>
        )}
      </section>

      {status?.connected && <QuarterStats refreshKey={refreshKey} />}

      <Sheet open={!!openDay} onClose={() => setOpenDay(null)} title={openDay ? prettyDay(openDay).toLowerCase() : ""}>
        {!open.length && <p className="text-sm text-ink/50">{COPY.restDay}</p>}
        <ul className="space-y-2">
          {open.map((a) => (
            <li key={a.strava_id} className="bg-white rounded-2xl p-4">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full grid place-items-center shrink-0" style={{ background: KIND_STYLE[a.kind].bg, color: KIND_STYLE[a.kind].fg }}>
                  <ActivityIcon kind={a.kind} type={a.type} />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold leading-tight truncate">{a.name || KINDS.find((k) => k.key === a.kind)?.label}</p>
                  <p className="text-xs text-ink/55">
                    {[fmtDuration(a.duration_s), fmtMiles(a.distance_m), new Date(a.start_time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </div>
              <label className="flex items-center justify-between mt-3 text-xs text-ink/55">
                counts as
                <select
                  value={a.manual_type ?? ""}
                  onChange={(e) => retag(a, e.target.value)}
                  className="bg-cream rounded-full px-3 py-1.5 text-sm text-ink"
                >
                  <option value="">{KINDS.find((k) => k.key === a.kind)?.label} (auto)</option>
                  {KINDS.map((k) => (
                    <option key={k.key} value={k.key}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </label>
            </li>
          ))}
        </ul>
      </Sheet>
      <Toast text={toast} />
    </main>
  );
}

