import { safe } from "@/lib/db";
import { HISTORY_START, stravaStatus, syncStrava } from "@/lib/strava";

// GET: connection status. POST: pull activities that started since the last sync (skips if synced in
// the last 10 minutes unless {force:true}). With no previous sync, pulls everything since Jan 1 2026.
export const GET = safe(async function GET() {
  return Response.json(await stravaStatus());
});

export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const status = await stravaStatus();
  if (!status.connected) return Response.json({ ...status, synced: 0 });
  const fresh = status.last_sync_at && Date.now() - new Date(status.last_sync_at).getTime() < 10 * 60_000;
  if (fresh && !b?.force) return Response.json({ ...status, synced: 0, skipped: true });
  const since = status.last_sync_at ? new Date(status.last_sync_at) : new Date(`${HISTORY_START}T00:00:00`);
  const result = await syncStrava(since);
  return Response.json({ ...(await stravaStatus()), synced: result.synced });
});
