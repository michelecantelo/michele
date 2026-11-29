"use client";

import { useEffect, useRef, useState } from "react";
import { Headline, Sheet, Toast, api } from "@/components/ui";
import { COPY, savedLine } from "@/lib/copy";
import { today, prettyDay } from "@/lib/day";
import { addNutrients, Nutrients, round } from "@/lib/nutrients";

type Item = { name: string; portion: string; nutrients: Nutrients };
type Result = { kind: "result"; items: Item[]; totals: Nutrients; assumptions: string[]; usual_id?: string; source: string };
type Question = { kind: "question"; question: string; options: string[] };
type Usual = { id: string; name: string; items: Item[]; times_logged: number };
type Msg =
  | { role: "me"; text: string }
  | { role: "q"; q: Question; original: string }
  | { role: "card"; result: Result; original: string; saved?: boolean }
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
  const [toast, setToast] = useState<string | null>(null);
  const [usualsOpen, setUsualsOpen] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("day");
    const useDay = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today();
    setDay(useDay);
    api<Usual[]>("/api/usuals").then(setUsuals).catch(() => {});
    api<{ settings: { show_calories: boolean }; paused: boolean }>(`/api/day?day=${useDay}`)
      .then((d) => {
        setShowCalories(d.settings.show_calories);
        setPaused(d.paused);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    // Braces matter: newer browsers return a Promise here, which React would try to run as cleanup.
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(null), 2200);
  };

  async function send(input: string, followUp?: { question: string; answer: string; original: string }) {
    const original = followUp?.original ?? input;
    setMsgs((m) => [...m, { role: "me", text: input }]);
    setText("");
    setBusy(true);
    try {
      const r = await api<Result | Question>("/api/food/parse", {
        method: "POST",
        json: { text: original, followUp: followUp && { question: followUp.question, answer: followUp.answer } },
      });
      setMsgs((m) => [...m, r.kind === "question" ? { role: "q", q: r, original } : { role: "card", result: r, original }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "note", text: e instanceof Error ? e.message : "something went wrong" }]);
    } finally {
      setBusy(false);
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
        const next = m.map((x, i) => (i === idx ? { ...msg, saved: true } : x));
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
    return <Headline line={COPY.paused} kicker="food log" />;
  }

  return (
    <main>
      <Headline line={COPY.log[0]} kicker={day === today() ? "today" : prettyDay(day)} />

      <div className="px-4 space-y-3">
        {msgs.map((m, i) => {
          if (m.role === "me")
            return (
              <div key={i} className="flex justify-end">
                <p className="bg-blue text-white rounded-3xl rounded-br-md px-4 py-3 max-w-[80%]">{m.text}</p>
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
                      onClick={() => send(o, { question: m.q.question, answer: o, original: m.original })}
                      className="bg-sky-tint rounded-full px-4 py-2 text-sm font-medium"
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
            );
          if (m.role === "card")
            return <ResultCard key={i} msg={m} showCalories={showCalories} onSave={() => save(i)} onChange={(items) => updateCard(i, items)} />;
          return <SuggestCard key={i} msg={m} onSave={(n) => saveUsual(i, n)} onDismiss={() => dismissUsual(i)} />;
        })}
        {busy && <p className="text-sm text-ink/50 px-2">thinking…</p>}
        <div ref={bottom} />
      </div>

      <div className="fixed left-0 right-0 z-20 max-w-md mx-auto px-4" style={{ bottom: "calc(env(safe-area-inset-bottom) + 84px)" }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim() && !busy) send(text.trim());
          }}
          className="flex gap-2"
        >
          <button
            type="button"
            onClick={() => setUsualsOpen(true)}
            className="bg-white rounded-full h-12 px-4 shrink-0 text-sm font-semibold shadow-sm"
            aria-label="Open usuals"
          >
            usuals
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="oat latte + avocado toast…"
            className="flex-1 bg-white rounded-full px-5 py-3.5 outline-none shadow-sm focus:ring-2 ring-blue"
          />
          <button disabled={busy || !text.trim()} className="bg-blue text-white rounded-full w-12 h-12 shrink-0 font-bold disabled:opacity-40" aria-label="Send">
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
  onSave,
  onChange,
}: {
  msg: Extract<Msg, { role: "card" }>;
  showCalories: boolean;
  onSave: () => void;
  onChange: (items: Item[]) => void;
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
          <span className="text-sm font-semibold text-forest">saved ✓</span>
        ) : (
          <button onClick={onSave} disabled={!items.length} className="bg-blue text-white rounded-full px-5 py-2 text-sm font-semibold">
            save
          </button>
        )}
      </div>
      {!msg.saved && <p className="text-[11px] text-ink/40 mt-2">tap an item to adjust it</p>}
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
