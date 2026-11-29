import { db, safe } from "@/lib/db";
import { stravaStatus, syncStrava } from "@/lib/strava";

// GET: connection status. POST: pull recent activities (skips if synced in the last 10 minutes
// unless {force:true}). The first sync after connecting backfills 45 days.
export const GET = safe(async function GET() {
  return Response.json(await stravaStatus());
});

export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const status = await stravaStatus();
  if (!status.connected) return Response.json({ ...status, synced: 0 });
  const fresh = status.last_sync_at && Date.now() - new Date(status.last_sync_at).getTime() < 10 * 60_000;
  if (fresh && !b?.force) return Response.json({ ...status, synced: 0, skipped: true });
  const { count } = await db().from("activities").select("strava_id", { count: "exact", head: true });
  const result = await syncStrava(count ? 4 : 46);
  return Response.json({ ...(await stravaStatus()), synced: result.synced });
});
