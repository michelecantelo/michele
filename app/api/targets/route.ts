import { db, bad, isDate, safe } from "@/lib/db";
import { NUTRIENT_KEYS, Targets } from "@/lib/nutrients";

export const GET = safe(async function GET() {
  const { data, error } = await db().from("targets").select("*").order("effective_from", { ascending: false });
  if (error) return bad(error.message, 500);
  return Response.json(data);
});

// Body: {values, effective_from}. effective_from must be today or tomorrow (client's local date);
// past days always keep the targets that were active then.
export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b || !isDate(b.effective_from) || !isDate(b.today)) return bad("missing dates");
  const tomorrow = new Date(b.today + "T12:00:00Z");
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowStr = tomorrow.toISOString().slice(0, 10);
  if (b.effective_from !== b.today && b.effective_from !== tomorrowStr) return bad("targets can only start today or tomorrow");

  const values: Targets = {};
  for (const k of NUTRIENT_KEYS) {
    const t = b.values?.[k];
    if (!t) continue;
    const min = t.min === "" || t.min == null ? undefined : Number(t.min);
    const max = t.max === "" || t.max == null ? undefined : Number(t.max);
    if ((min !== undefined && !isFinite(min)) || (max !== undefined && !isFinite(max))) return bad(`bad number for ${k}`);
    if (min !== undefined || max !== undefined) values[k] = { ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
  }

  const { error } = await db()
    .from("targets")
    .upsert({ effective_from: b.effective_from, values, day_type_addons: b.day_type_addons ?? {} }, { onConflict: "effective_from" });
  if (error) return bad(error.message, 500);
  return Response.json({ ok: true });
});
