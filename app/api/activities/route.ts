import { NextRequest } from "next/server";
import { db, bad, isDate, safe } from "@/lib/db";
import { KINDS, kindOf } from "@/lib/activity";

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD: activities in range, each with its Michele "kind".
export const GET = safe(async function GET(request: NextRequest) {
  const from = request.nextUrl.searchParams.get("from");
  const to = request.nextUrl.searchParams.get("to");
  if (!isDate(from) || !isDate(to)) return bad("from and to must be YYYY-MM-DD");
  const { data, error } = await db().from("activities").select("*").gte("day", from).lte("day", to).order("start_time");
  if (error) return bad(error.message, 500);
  return Response.json(
    data.map((a) => ({
      ...a,
      duration_s: Number(a.duration_s),
      distance_m: Number(a.distance_m),
      kind: kindOf(a.type, a.name, a.manual_type, a.description),
    })),
  );
});

// PATCH {strava_id, manual_type}: retag an activity (e.g. yoga -> hot yoga). manual_type null = auto.
export const PATCH = safe(async function PATCH(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b?.strava_id) return bad("missing strava_id");
  const manual = b.manual_type && KINDS.some((k) => k.key === b.manual_type) ? b.manual_type : null;
  const { error } = await db().from("activities").update({ manual_type: manual }).eq("strava_id", b.strava_id);
  if (error) return bad(error.message, 500);
  return Response.json({ ok: true });
});
