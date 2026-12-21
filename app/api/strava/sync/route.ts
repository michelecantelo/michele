import { db, safe } from "@/lib/db";
import { stravaStatus, syncStrava } from "@/lib/strava";

// GET: connection status. POST: pull recent activities (skips if synced in the last 10 minutes
// unless {force:true}). A full re-pull goes back to Jan 1 2026.
const BACKFILL_SINCE = "2026-01-01";
// strava_tokens.backfilled_since holds the day of the last full re-pull. A full re-pull runs when it's
// missing or older than this date (bump it to force one more, e.g. after fixing a sync bug).
const FULL_RESYNC_AFTER = "2026-12-21";

export const GET = safe(async function GET() {
  return Response.json(await stravaStatus());
});

export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const status = await stravaStatus();
  if (!status.connected) return Response.json({ ...status, synced: 0 });
  const fresh = status.last_sync_at && Date.now() - new Date(status.last_sync_at).getTime() < 10 * 60_000;
  const { data: tok } = await db().from("strava_tokens").select("backfilled_since").eq("id", 1).maybeSingle();
  const needsFull = !tok?.backfilled_since || tok.backfilled_since < FULL_RESYNC_AFTER;
  if (fresh && !b?.force && !needsFull) return Response.json({ ...status, synced: 0, skipped: true });
  // Normally: everything since the last sync, plus a few days' margin for late uploads and edits,
  // so a stretch without opening the app never leaves a gap.
  const sinceLast = status.last_sync_at ? Math.ceil((Date.now() - new Date(status.last_sync_at).getTime()) / 86400_000) : 999;
  const full = Math.ceil((Date.now() - Date.parse(BACKFILL_SINCE)) / 86400_000) + 1;
  const days = needsFull ? full : Math.min(full, sinceLast + 4);
  const result = await syncStrava(days);
  if (needsFull) await db().from("strava_tokens").update({ backfilled_since: new Date().toISOString().slice(0, 10) }).eq("id", 1);
  return Response.json({ ...(await stravaStatus()), synced: result.synced });
});
