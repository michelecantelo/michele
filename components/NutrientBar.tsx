import { closeness, round, Target } from "@/lib/nutrients";

// A calm bar: the target band is shaded, the amount fills in blue. Never red, never "over".
export function NutrientBar({ label, unit, value, target }: { label: string; unit: string; value: number; target?: Target }) {
  const hi = target?.max ?? target?.min ?? 0;
  const scale = Math.max(value, hi * 1.25, 1);
  const pct = (n: number) => `${Math.min(100, (n / scale) * 100)}%`;
  const bandStart = target?.min !== undefined ? pct(target.min) : "0%";
  const bandEnd = target?.max !== undefined ? pct(target.max) : pct(scale);
  const c = closeness(value, target);
  const targetText =
    target?.min !== undefined && target?.max !== undefined
      ? `${target.min}–${target.max}`
      : target?.max !== undefined
        ? `up to ${target.max}`
        : target?.min !== undefined
          ? `${target.min}+`
          : null;

  return (
    <div>
      <div className="flex items-baseline justify-between text-sm mb-1.5">
        <span className="font-semibold">{label}</span>
        <span className="text-ink/60">
          <span className="text-ink font-semibold">{round(value, unit)}</span>
          {targetText && ` / ${targetText}`} {unit}
          {c !== null && c === 100 && <span className="ml-1.5 text-forest">●</span>}
        </span>
      </div>
      <div className="relative h-3 rounded-full bg-mist overflow-hidden">
        {target && (
          <div className="absolute inset-y-0 bg-sky/40" style={{ left: bandStart, width: `calc(${bandEnd} - ${bandStart})` }} />
        )}
        {/* orange once past the top of the range; under is just "not done yet" during the day */}
        <div
          className={`absolute inset-y-0 left-0 rounded-full ${target?.max !== undefined && value > target.max ? "bg-tangerine" : "bg-blue"}`}
          style={{ width: pct(value) }}
        />
      </div>
    </div>
  );
}
