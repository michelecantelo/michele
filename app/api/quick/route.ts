import { NextRequest } from "next/server";
import { db, bad, isDate, safe } from "@/lib/db";

export const GET = safe(async function GET() {
  const { data, error } = await db()
    .from("quick_log_options")
    .select("*")
    .eq("active", true)
    .order("category")
    .order("sort");
  if (error) return bad(error.message, 500);
  return Response.json(data);
});

export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b?.option_id || !isDate(b.day)) return bad("missing option or day");
  const { data: opt, error: e1 } = await db().from("quick_log_options").select("*").eq("id", b.option_id).single();
  if (e1 || !opt) return bad("unknown option", 404);
  const { data, error } = await db()
    .from("quick_logs")
    .insert({
      day: b.day,
      option_id: opt.id,
      category: opt.category,
      label: opt.category === "water" && b.water_oz ? "Water" : opt.label,
      nutrients: opt.nutrients,
      caffeine_mg: opt.caffeine_mg,
      std_drinks: opt.std_drinks,
      thc_mg: opt.thc_mg,
      water_oz: b.water_oz ?? opt.water_oz,
    })
    .select()
    .single();
  if (error) return bad(error.message, 500);
  return Response.json(data);
});

export const DELETE = safe(async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return bad("missing id");
  const { error } = await db().from("quick_logs").delete().eq("id", id);
  if (error) return bad(error.message, 500);
  return Response.json({ ok: true });
});
