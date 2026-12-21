"use client";

import { useEffect, useRef, useState } from "react";
import { Headline, Sheet, Toast, api } from "@/components/ui";
import { COPY, savedLine } from "@/lib/copy";
import { today, prettyDay, addDays, parseDay } from "@/lib/day";
import { addNutrients, Nutrients, round } from "@/lib/nutrients";

type Item = { name: string; portion: string; nutrients: Nutrients };
type Result = { kind: "result"; items: Item[]; totals: Nutrients; assumptions: string[]; usual_id?: string; source: string };
type Question = { kind: "question"; question: string; options: string[] };
type Usual = { id: string; name: string; items: Item[]; times_logged: number };
type Img = { data: string; media_type: "image/jpeg"; preview: string };
type Msg =
  | { role: "me"; text: string; image?: string }
  | { role: "q"; q: Question; original: string; image?: Img }
  | { role: "card"; result: Result; original: string; saved?: boolean; savedDay?: string }
  | { role: "suggest"; signature: string; name: string; items: Item[]; done?: boolean }
  | { role: "note"; text: string };

const totalsOf = (items: Item[]) => items.reduce<Nutrients>((a, i) => addNutrients(a, i.nutrients), {});

export default function LogPage() {
  const [day, setDay] = useState(today());
  const [text, setText] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [usuals, setUsuals] = useState<Usual[]>([]);
  const [showCalories, setShowCalories] = useState(true);
  const [paused, setPaused] = useState(false);
  const [pauseKind, setPauseKind] = useState<"day" | "range" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [usualsOpen, setUsualsOpen] = useState(false);
  const [photo, setPhoto] = useState<Img | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("day");
    const useDay = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today();
    setDay(useDay);
    api<Usual[]>("/api/usuals").then(setUsuals).catch(() => {});
  }, []);

  useEffect(() => {
    api<{ settings: { show_calories: boolean }; paused: boolean; pause_kind: "day" | "range" | null }>(`/api/day?day=${day}`)
      .then((d) => {
        setShowCalories(d.settings.show_calories);
        setPaused(d.paused);
        setPauseKind(d.pause_kind);
      })
      .catch(() => {});
  }, [day]);

  // Switch which day new entries go to; kept in the URL so a refresh stays on it.
  function pickDay(d: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today()) return;
    setDay(d);
    const url = d === today() ? "/log" : `/log?day=${d}`;
    window.history.replaceState(null, "", url);
  }

  useEffect(() => {
    // Braces matter: newer browsers return a Promise here, which React would try to run as cleanup.
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(null), 2200);
  };

  async function send(input: string, followUp?: { question: string; answer: string; original: string }, img?: Img | null) {
    const original = followUp?.original ?? input;
    const image = img ?? null;
    setMsgs((m) => [...m, { role: "me", text: input, image: followUp ? undefined : image?.preview }]);
    setText("");
    setPhoto(null);
    setBusy(true);
    try {
      const r = await api<Result | Question>("/api/food/parse", {
        method: "POST",
        json: {
          text: original,
          image: image ? { data: image.data, media_type: image.media_type } : undefined,
          followUp: followUp && { question: followUp.question, answer: followUp.answer },
        },
      });
      const label = original || "photo";
      setMsgs((m) => [
        ...m,
        r.kind === "question" ? { role: "q", q: r, original, image: image ?? undefined } : { role: "card", result: r, original: label },
      ]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "note", text: e instanceof Error ? e.message : "something went wrong" }]);
    } finally {
      setBusy(false);
    }
  }

  // Shrinks the photo on the phone before sending (faster, cheaper, fits upload limits).
  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise((ok, fail) => {
        img.onload = ok;
        img.onerror = fail;
        img.src = url;
      });
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      setPhoto({ data: dataUrl.split(",")[1], media_type: "image/jpeg", preview: dataUrl });
    } catch {
      flash("couldn't read that photo, try another");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function saveAsUsual(items: Item[]) {
    const name = prompt("name this usual", items.map((i) => i.name).join(" + ").slice(0, 60));
    if (!name?.trim()) return;
    try {
      const u = await api<Usual>("/api/usuals", { method: "POST", json: { name: name.trim(), items } });
      setUsuals((list) => [u, ...list]);
      flash("saved to your usuals");
    } catch (e) {
      flash(e instanceof Error ? e.message : "couldn't save");
    }
  }

  async function save(idx: number) {
    const msg = msgs[idx];
    if (msg.role !== "card") return;
    try {
      const res = await api<{ suggestUsual?: { signature: string; name: string } | null }>("/api/food", {
        method: "POST",
        json: { day, raw_text: msg.original, items: msg.result.items, assumptions: msg.result.assumptions, usual_id: msg.result.usual_id },
      });
      setMsgs((m) => {
        const next = m.map((x, i) => (i === idx ? { ...msg, saved: true, savedDay: day } : x));
        if (res.suggestUsual) next.push({ role: "suggest", ...res.suggestUsual, items: msg.result.items });
        return next;
      });
      flash(savedLine());
    } catch (e) {
      flash(e instanceof Error ? e.message : "couldn't save");
    }
  }

  function updateCard(idx: number, items: Item[]) {
    setMsgs((m) =>
      m.map((x, i) => (i === idx && x.role === "card" ? { ...x, result: { ...x.result, items, totals: totalsOf(items), usual_id: undefined } } : x)),
    );
  }

  async function saveUsual(idx: number, name: string) {
    const msg = msgs[idx];
    if (msg.role !== "suggest") return;
    try {
      const u = await api<Usual>("/api/usuals", { method: "POST", json: { name, items: msg.items } });
      setUsuals((list) => [u, ...list]);
      setMsgs((m) => m.map((x, i) => (i === idx ? { ...msg, done: true } : x)));
      flash("saved to your usuals");
    } catch (e) {
      flash(e instanceof Error ? e.message : "couldn't save");
    }
  }

  async function dismissUsual(idx: number) {
    const msg = msgs[idx];
    if (msg.role !== "suggest") return;
    await api("/api/usuals", { method: "POST", json: { dismissSignature: msg.signature } }).catch(() => {});
    setMsgs((m) => m.map((x, i) => (i === idx ? { ...msg, done: true } : x)));
  }

  if (paused) {
    return (
      <main>
        <Headline line={COPY.paused} kicker="food log" />
        <DayPicker day={day} onPick={pickDay} />
        {pauseKind === "day" && (
          <div className="px-4">
            <button
              onClick={async () => {
                await api("/api/pause-day", { method: "POST", json: { day, paused: false } }).catch(() => {});
                setPaused(false);
                setPauseKind(null);
              }}
              className="w-full bg-blue text-white rounded-full py-3 text-sm font-semibold"
            >
              track this day after all
            </button>
          </div>
        )}
      </main>
    );
  }

  return (
    <main>
      <Headline line={COPY.log[0]} />
      <DayPicker day={day} onPick={pickDay} />

      <div className="px-4 space-y-3">
        {msgs.map((m, i) => {
          if (m.role === "me")
            return (
              <div key={i} className="flex justify-end">
                <div className="bg-blue text-white rounded-3xl rounded-br-md px-2 py-2 max-w-[80%]">
                  {m.image && <img src={m.image} alt="your photo" className="rounded-2xl max-h-48 mb-1" />}
                  {m.text && <p className="px-2 py-1">{m.text}</p>}
                </div>
              </div>
            );
          if (m.role === "note") return <p key={i} className="text-sm text-ink/60 px-2">{m.text}</p>;
          if (m.role === "q")
            return (
              <div key={i} className="card p-4">
                <p className="mb-3">{m.q.question}</p>
                <div className="flex flex-wrap gap-2">
                  {m.q.options.map((o) => (
                    <button
                      key={o}
                      disabled={busy}
                      onClick={() => send(o, { question: m.q.question, answer: o, original: m.original }, m.image)}
                      className="bg-sky-tint rounded-full px-4 py-2 text-sm font-medium"
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
            );
          if (m.role === "card")
            return <ResultCard key={i} msg={m} showCalories={showCalories} day={day} onSave={() => save(i)} onChange={(items) => updateCard(i, items)} onUsual={() => saveAsUsual(m.result.items)} />;
          return <SuggestCard key={i} msg={m} onSave={(n) => saveUsual(i, n)} onDismiss={() => dismissUsual(i)} />;
        })}
        {busy && <p className="text-sm text-ink/50 px-2">thinking…</p>}
        <div ref={bottom} />
      </div>

      <div className="fixed left-0 right-0 z-20 max-w-md mx-auto px-4" style={{ bottom: "calc(env(safe-area-inset-bottom) + 84px)" }}>
        {photo && (
          <div className="flex items-center gap-2 mb-2">
            <img src={photo.preview} alt="photo to send" className="w-14 h-14 object-cover rounded-xl" />
            <span className="text-xs text-ink/60">add a note if you want (e.g. &quot;dairy-free, ate half&quot;), then send</span>
            <button onClick={() => setPhoto(null)} className="ml-auto text-ink/40 px-2" aria-label="Remove photo">
              ✕
            </button>
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0])} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if ((text.trim() || photo) && !busy) send(text.trim(), undefined, photo);
          }}
          className="flex gap-2"
        >
          <button
            type="button"
            onClick={() => setUsualsOpen(true)}
            className="bg-white rounded-full h-12 px-3.5 shrink-0 text-sm font-semibold shadow-sm"
            aria-label="Open usuals"
          >
            usuals
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="bg-white rounded-full w-12 h-12 shrink-0 grid place-items-center shadow-sm"
            aria-label="Add a photo of a meal or nutrition label"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={photo ? "add a note…" : "oat latte + toast…"}
            className="flex-1 min-w-0 bg-white rounded-full px-4 py-3.5 outline-none shadow-sm focus:ring-2 ring-blue"
          />
          <button disabled={busy || (!text.trim() && !photo)} className="bg-blue text-white rounded-full w-12 h-12 shrink-0 font-bold disabled:opacity-40" aria-label="Send">
            ↑
          </button>
        </form>
      </div>
      <div className="h-24" />
      <Sheet open={usualsOpen} onClose={() => setUsualsOpen(false)} title="usuals">
        {!usuals.length && <p className="text-sm text-ink/50">none yet. meals you log 3 times can be saved here.</p>}
        <ul className="space-y-2">
          {usuals.map((u) => {
            const t = totalsOf(u.items);
            return (
              <li key={u.id}>
                <button
                  disabled={busy}
                  onClick={() => {
                    setUsualsOpen(false);
                    send(u.name);
                  }}
                  className="w-full bg-white rounded-2xl px-4 py-3 text-left flex items-center justify-between"
                >
                  <span>
                    <span className="font-semibold block">{u.name}</span>
                    <span className="text-xs text-ink/50">
                      {showCalories && `${round(t.calories, "kcal")} kcal · `}P {round(t.protein_g, "g")} · C {round(t.carbs_g, "g")} · F {round(t.fat_g, "g")}
                    </span>
                  </span>
                  <span className="text-blue font-bold text-lg">+</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-ink/40 mt-4">tap one to add it, then review and save. rename or delete usuals in settings.</p>
      </Sheet>
      <Toast text={toast} />
    </main>
  );
}

function ResultCard({
  msg,
  showCalories,
  day,
  onSave,
  onChange,
  onUsual,
}: {
  msg: Extract<Msg, { role: "card" }>;
  showCalories: boolean;
  day: string;
  onSave: () => void;
  onChange: (items: Item[]) => void;
  onUsual: () => void;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const { items, totals, assumptions, source } = msg.result;
  const fields: { key: keyof Nutrients; label: string }[] = [
    ...(showCalories ? [{ key: "calories" as const, label: "kcal" }] : []),
    { key: "protein_g", label: "protein g" },
    { key: "carbs_g", label: "carbs g" },
    { key: "fat_g", label: "fat g" },
    { key: "sat_fat_g", label: "sat fat g" },
  ];

  const setField = (idx: number, key: keyof Nutrients, value: string) => {
    const next = items.map((it, i) => (i === idx ? { ...it, nutrients: { ...it.nutrients, [key]: value === "" ? undefined : Number(value) } } : it));
    onChange(next);
  };

  return (
    <div className="card p-4">
      {source === "usual" && <p className="text-xs font-semibold text-tangerine mb-2">your usual ✦</p>}
      <ul className="space-y-2">
        {items.map((it, idx) => (
          <li key={idx}>
            <button className="w-full text-left" onClick={() => !msg.saved && setEditing(editing === idx ? null : idx)}>
              <p className="font-semibold leading-tight">{it.name}</p>
              <p className="text-sm text-ink/60">
                {it.portion}
                {showCalories && ` · ${round(it.nutrients.calories, "kcal")} kcal`} · P {round(it.nutrients.protein_g, "g")} · C {round(it.nutrients.carbs_g, "g")} · F{" "}
                {round(it.nutrients.fat_g, "g")}
              </p>
            </button>
            {editing === idx && (
              <div className="grid grid-cols-2 gap-2 mt-2">
                {fields.map((f) => (
                  <label key={f.key} className="text-xs text-ink/60">
                    {f.label}
                    <input
                      inputMode="decimal"
                      defaultValue={it.nutrients[f.key] ?? ""}
                      onChange={(e) => setField(idx, f.key, e.target.value)}
                      className="w-full bg-cream rounded-xl px-3 py-2 text-ink"
                    />
                  </label>
                ))}
                <button onClick={() => onChange(items.filter((_, i) => i !== idx))} className="col-span-2 text-sm text-ink/60 py-1">
                  remove this item
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {assumptions.length > 0 && (
        <p className="text-xs text-ink/50 mt-3">assumed: {assumptions.join("; ")}</p>
      )}
      <div className="flex items-center justify-between mt-4 pt-3 border-t border-mist">
        <p className="text-sm font-medium">
          {showCalories && `${round(totals.calories, "kcal")} kcal · `}P {round(totals.protein_g, "g")} · C {round(totals.carbs_g, "g")} · F {round(totals.fat_g, "g")}
        </p>
        {msg.saved ? (
          <span className="text-sm font-semibold text-forest">
            saved{msg.savedDay && msg.savedDay !== today() ? ` to ${shortDay(msg.savedDay)}` : ""} ✓
          </span>
        ) : (
          <button onClick={onSave} disabled={!items.length} className="bg-blue text-white rounded-full px-5 py-2 text-sm font-semibold">
            {day === today() ? "save" : `save to ${shortDay(day)}`}
          </button>
        )}
      </div>
      <div className="flex justify-between items-center mt-2">
        {!msg.saved ? <p className="text-[11px] text-ink/40">tap an item to adjust it</p> : <span />}
        {source !== "usual" && (
          <button onClick={onUsual} className="text-[11px] font-semibold text-blue">
            save as usual
          </button>
        )}
      </div>
    </div>
  );
}

function SuggestCard({ msg, onSave, onDismiss }: { msg: Extract<Msg, { role: "suggest" }>; onSave: (name: string) => void; onDismiss: () => void }) {
  const [name, setName] = useState(msg.name);
  if (msg.done) return null;
  return (
    <div className="card p-4 bg-tangerine-tint">
      <p className="font-semibold mb-2">you&apos;ve had this a few times. save as a usual?</p>
      <input value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-white rounded-full px-4 py-2.5 mb-3" />
      <div className="flex gap-2">
        <button onClick={() => onSave(name)} className="bg-blue text-white rounded-full px-5 py-2 text-sm font-semibold">
          save usual
        </button>
        <button onClick={onDismiss} className="rounded-full px-4 py-2 text-sm text-ink/60">
          not this one
        </button>
      </div>
    </div>
  );
}

const shortDay = (d: string) => parseDay(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

// Which day new food goes to: arrows step a day, tapping the label opens the phone's date picker.
function DayPicker({ day, onPick }: { day: string; onPick: (d: string) => void }) {
  const t = today();
  const isToday = day === t;
  const label = isToday ? "today" : day === addDays(t, -1) ? "yesterday" : prettyDay(day);
  return (
    <div className="px-4 pb-3 flex items-center gap-2">
      <button onClick={() => onPick(addDays(day, -1))} aria-label="Previous day" className="w-10 h-10 rounded-full bg-white grid place-items-center text-lg">
        ‹
      </button>
      <label className={`relative flex-1 h-10 rounded-full flex items-center justify-center text-sm font-semibold ${isToday ? "bg-white" : "bg-tangerine text-white"}`}>
        <span>logging for {label}</span>
        <input
          type="date"
          value={day}
          max={t}
          onChange={(e) => onPick(e.target.value)}
          className="absolute inset-0 opacity-0"
          aria-label="Pick a day to log for"
        />
      </label>
      <button onClick={() => onPick(addDays(day, 1))} disabled={isToday} aria-label="Next day" className="w-10 h-10 rounded-full bg-white grid place-items-center text-lg disabled:opacity-30">
        ›
      </button>
    </div>
  );
}
