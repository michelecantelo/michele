import { NextRequest } from "next/server";
import { db, bad, isDate, safe } from "@/lib/db";
import { getSettings, signatureOf } from "@/lib/data";
import { Item, totalsOf } from "@/lib/parse";

const SUGGEST_AFTER = 3;

export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b || !isDate(b.day) || !Array.isArray(b.items) || !b.items.length) return bad("missing day or items");
  const items = b.items as Item[];
  const signature = signatureOf(items);

  const { data: entry, error } = await db()
    .from("food_entries")
    .insert({
      day: b.day,
      raw_text: String(b.raw_text ?? ""),
      items,
      totals: totalsOf(items),
      assumptions: Array.isArray(b.assumptions) ? b.assumptions : [],
      usual_id: b.usual_id ?? null,
      signature,
      note: b.note ?? null,
    })
    .select()
    .single();
  if (error) return bad(error.message, 500);

  if (b.usual_id) {
    const { data: u } = await db().from("usuals").select("times_logged").eq("id", b.usual_id).single();
    if (u) await db().from("usuals").update({ times_logged: u.times_logged + 1 }).eq("id", b.usual_id);
    return Response.json({ entry });
  }

  // Offer "Save as a usual?" once a meal has been logged 3 times (not necessarily in a row).
  const [{ count }, settings, { data: existing }] = await Promise.all([
    db().from("food_entries").select("id", { count: "exact", head: true }).eq("signature", signature).is("usual_id", null),
    getSettings(),
    db().from("usuals").select("items"),
  ]);
  const alreadyUsual = (existing ?? []).some((u) => signatureOf(u.items as Item[]) === signature);
  const suggest =
    (count ?? 0) >= SUGGEST_AFTER && !alreadyUsual && !settings.dismissed_usual_signatures.includes(signature)
      ? { signature, name: items.map((i) => i.name).join(" + ").slice(0, 60) }
      : null;
  return Response.json({ entry, suggestUsual: suggest });
});

export const DELETE = safe(async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return bad("missing id");
  const { error } = await db().from("food_entries").delete().eq("id", id);
  if (error) return bad(error.message, 500);
  return Response.json({ ok: true });
});
