import type { Nutrients, Targets } from "@/lib/nutrients";

// Share of calories from protein (4 kcal/g), carbs (4 kcal/g) and fat (9 kcal/g).
const MACROS = [
  { key: "protein_g", label: "Protein", kcal: 4, color: "#1A4395" },
  { key: "carbs_g", label: "Carbs", kcal: 4, color: "#2E9BE6" },
  { key: "fat_g", label: "Fat", kcal: 9, color: "#FFD25E" },
] as const;

export function macroSplit(n: { protein_g?: number; carbs_g?: number; fat_g?: number }) {
  const kcal = MACROS.map((m) => (n[m.key] ?? 0) * m.kcal);
  const total = kcal.reduce((a, b) => a + b, 0);
  return total > 0 ? kcal.map((k) => (k / total) * 100) : null;
}

// The split implied by the middle of each target range (only when all three have targets).
export function targetSplit(t: Targets | undefined) {
  if (!t) return null;
  const mid = (k: "protein_g" | "carbs_g" | "fat_g") => {
    const r = t[k];
    if (!r) return undefined;
    return r.min !== undefined && r.max !== undefined ? (r.min + r.max) / 2 : (r.min ?? r.max);
  };
  const p = mid("protein_g"), c = mid("carbs_g"), f = mid("fat_g");
  if (p === undefined || c === undefined || f === undefined) return null;
  return macroSplit({ protein_g: p, carbs_g: c, fat_g: f });
}

function Ring({ split, size, stroke }: { split: number[] | null; size: number; stroke: number }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E4E6EA" strokeWidth={stroke} />
      {split?.map((pct, i) => {
        const len = (pct / 100) * C;
        const el = (
          <circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={MACROS[i].color}
            strokeWidth={stroke}
            strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`}
            strokeDashoffset={-offset}
          />
        );
        offset += len;
        return el;
      })}
    </svg>
  );
}

export function MacroDonut({
  totals,
  targets,
  compare,
  compareLabel,
  title = "macro split",
}: {
  totals: Nutrients;
  targets?: Targets;
  compare?: Nutrients;
  compareLabel?: string;
  title?: string;
}) {
  const split = macroSplit(totals);
  const tSplit = targetSplit(targets);
  const cSplit = compare ? macroSplit(compare) : null;
  const pct = (v: number | undefined) => (v === undefined ? "–" : `${Math.round(v)}%`);
  return (
    <div role="img" aria-label={split ? `${title}: protein ${pct(split[0])}, carbs ${pct(split[1])}, fat ${pct(split[2])} of calories` : `${title}: nothing logged`}>
      <div className="flex items-center gap-5">
        <div className="relative">
          <Ring split={split} size={112} stroke={16} />
          <span className="absolute inset-0 grid place-items-center text-[11px] text-ink/50 text-center leading-tight">
            {split ? (
              <>
                % of
                <br />
                calories
              </>
            ) : (
              "no food yet"
            )}
          </span>
        </div>
        <ul className="flex-1 space-y-2 text-sm">
          {MACROS.map((m, i) => (
            <li key={m.key} className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ background: m.color }} />
              <span className="flex-1">{m.label}</span>
              <span className="font-semibold">{pct(split?.[i])}</span>
              {cSplit && <span className="text-ink/45 text-xs w-14 text-right">vs {pct(cSplit[i])}</span>}
            </li>
          ))}
        </ul>
      </div>
      {tSplit && (
        <p className="text-[11px] text-ink/45 mt-3">
          your targets work out to about {Math.round(tSplit[0])}% protein · {Math.round(tSplit[1])}% carbs · {Math.round(tSplit[2])}% fat
          {cSplit && compareLabel ? ` · "vs" = ${compareLabel}` : ""}
        </p>
      )}
    </div>
  );
}
