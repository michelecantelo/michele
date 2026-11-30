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

function Arcs({ split, size, r, stroke, opacity = 1 }: { split: number[] | null; size: number; r: number; stroke: number; opacity?: number }) {
  const C = 2 * Math.PI * r;
  let offset = 0;
  return (
    <>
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
            strokeOpacity={opacity}
            strokeWidth={stroke}
            strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`}
            strokeDashoffset={-offset}
          />
        );
        offset += len;
        return el;
      })}
    </>
  );
}

// Outer thick ring = what you ate; inner thin ring = the split your targets work out to.
function Ring({ split, target, size }: { split: number[] | null; target: number[] | null; size: number }) {
  const outer = 16;
  const inner = 7;
  const rOuter = (size - outer) / 2;
  const rInner = rOuter - outer / 2 - 4 - inner / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0" aria-hidden="true">
      <Arcs split={split} size={size} r={rOuter} stroke={outer} />
      {target && <Arcs split={target} size={size} r={rInner} stroke={inner} opacity={0.55} />}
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
          <Ring split={split} target={tSplit} size={124} />
          <span className="absolute inset-0 grid place-items-center text-[10px] text-ink/50 text-center leading-tight">
            {split ? (
              <>
                % of
                <br />
                calories
              </>
            ) : (
              <>
                no food
                <br />
                yet
              </>
            )}
          </span>
        </div>
        <ul className="flex-1 min-w-0 space-y-1.5 text-sm">
          {MACROS.map((m, i) => (
            <li key={m.key}>
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ background: m.color }} />
                <span className="flex-1">{m.label}</span>
                <span className="font-semibold">{pct(split?.[i])}</span>
              </span>
              {(tSplit || cSplit) && (
                <span className="block text-[11px] text-ink/45 pl-5 leading-tight">
                  {[tSplit && `target ${pct(tSplit[i])}`, cSplit && `vs ${pct(cSplit[i])}`].filter(Boolean).join(" · ")}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
      {(tSplit || cSplit) && (
        <p className="text-[11px] text-ink/45 mt-3">
          {tSplit && "outer ring = what you ate · inner ring = your targets"}
          {tSplit && cSplit && " · "}
          {cSplit && compareLabel && `"vs" = ${compareLabel}`}
        </p>
      )}
    </div>
  );
}
