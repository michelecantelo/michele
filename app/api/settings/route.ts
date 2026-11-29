import { db, bad, isDate, safe } from "@/lib/db";
import { getSettings } from "@/lib/data";

export const GET = safe(async function GET() {
  return Response.json(await getSettings());
});

export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b) return bad("missing body");
  const patch: Record<string, unknown> = {};
  if (typeof b.show_calories === "boolean") patch.show_calories = b.show_calories;
  if (typeof b.water_counts_drinks === "boolean") patch.water_counts_drinks = b.water_counts_drinks;
  if (typeof b.pantry === "string") patch.pantry = b.pantry.slice(0, 8000);
  if ("pause_from" in b) patch.pause_from = isDate(b.pause_from) ? b.pause_from : null;
  if ("pause_to" in b) patch.pause_to = isDate(b.pause_to) ? b.pause_to : null;
  const { error } = await db().from("settings").update(patch).eq("id", 1);
  if (error) return bad(error.message, 500);
  return Response.json(await getSettings());
});
