import "server-only";
import { db } from "@/lib/db";

const API = "https://www.strava.com/api/v3";

// The public address of the app, for Strava's return trip. Behind Vercel's proxy the request URL
// can carry an internal host, so prefer APP_URL, then the forwarded host header.
export function publicOrigin(request: Request): string {
  const fixed = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (fixed) return fixed;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  const proto = request.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto.split(",")[0]}://${host.split(",")[0]}`;
}

export function stravaConfigured() {
  return !!(process.env.STRAVA_CLIENT_ID?.trim() && process.env.STRAVA_CLIENT_SECRET?.trim());
}

export async function exchangeCode(code: string) {
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID?.trim(),
      client_secret: process.env.STRAVA_CLIENT_SECRET?.trim(),
      code,
      grant_type: "authorization_code",
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Strava sign-in failed (${res.status}): ${body.message ?? JSON.stringify(body)}`);
  const { error } = await db().from("strava_tokens").upsert({
    id: 1,
    access_token: body.access_token,
    refresh_token: body.refresh_token,
    expires_at: body.expires_at,
    athlete_id: body.athlete?.id ?? null,
  });
  if (error) throw error;
}

async function accessToken(): Promise<string | null> {
  const { data } = await db().from("strava_tokens").select("*").eq("id", 1).maybeSingle();
  if (!data) return null;
  if (Number(data.expires_at) * 1000 > Date.now() + 120_000) return data.access_token;
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID?.trim(),
      client_secret: process.env.STRAVA_CLIENT_SECRET?.trim(),
      refresh_token: data.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Strava token refresh failed (${res.status}): ${body.message ?? JSON.stringify(body)}`);
  await db().from("strava_tokens").update({ access_token: body.access_token, refresh_token: body.refresh_token, expires_at: body.expires_at }).eq("id", 1);
  return body.access_token;
}

export async function stravaStatus() {
  const { data } = await db().from("strava_tokens").select("athlete_id, last_sync_at").eq("id", 1).maybeSingle();
  return { configured: stravaConfigured(), connected: !!data, last_sync_at: (data?.last_sync_at as string | null) ?? null };
}

type StravaActivity = {
  id: number;
  name: string;
  sport_type?: string;
  type: string;
  start_date: string;
  start_date_local: string;
  moving_time: number;
  elapsed_time: number;
  distance: number;
};

// Pulls activities started in the last `days` days and mirrors them (adds, updates, and removes
// ones deleted on Strava within that window). Manual retags are kept.
// Full history starts here (first connect, or if there's never been a sync).
export const HISTORY_START = "2026-01-01";

// Pull every activity that started after `since` (normally the last sync).
export async function syncStrava(since: Date) {
  const token = await accessToken();
  if (!token) return { synced: 0, connected: false };
  const after = Math.floor(since.getTime() / 1000);
  const all: StravaActivity[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`${API}/athlete/activities?after=${after}&per_page=100&page=${page}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Strava activities failed (${res.status}): ${body?.message ?? ""}`);
    all.push(...(body as StravaActivity[]));
    if ((body as unknown[]).length < 100) break;
  }
  if (all.length) {
    const rows = all.map((a) => ({
      strava_id: a.id,
      start_time: a.start_date,
      day: a.start_date_local.slice(0, 10),
      type: a.sport_type || a.type,
      name: a.name ?? "",
      duration_s: a.moving_time > 0 ? a.moving_time : a.elapsed_time,
      distance_m: a.distance ?? 0,
    }));
    const { error } = await db().from("activities").upsert(rows, { onConflict: "strava_id", ignoreDuplicates: false });
    if (error) throw error;
  }
  // Remove activities deleted on Strava within the synced window.
  const keep = all.map((a) => a.id);
  let del = db().from("activities").delete().gte("start_time", new Date(after * 1000).toISOString());
  if (keep.length) del = del.not("strava_id", "in", `(${keep.join(",")})`);
  await del;
  await fillYogaDescriptions(token, all);
  await db().from("strava_tokens").update({ last_sync_at: new Date().toISOString() }).eq("id", 1);
  return { synced: all.length, connected: true };
}

// The activity list has no descriptions, so yoga sessions get one detail fetch each (to spot
// "hot" / Heatwise in the description). Recent ones are re-checked in case she edits it after.
async function fillYogaDescriptions(token: string, all: StravaActivity[]) {
  const yoga = all.filter((a) => (a.sport_type || a.type).toLowerCase() === "yoga");
  if (!yoga.length) return;
  const { data } = await db().from("activities").select("strava_id, description").in("strava_id", yoga.map((a) => a.id));
  const have = new Map((data ?? []).map((r) => [Number(r.strava_id), r.description as string | null]));
  const recent = Date.now() - 3 * 86400_000;
  const todo = yoga.filter((a) => have.get(a.id) == null || Date.parse(a.start_date) > recent).slice(0, 40);
  for (const a of todo) {
    const res = await fetch(`${API}/activities/${a.id}`, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) continue; // try again next sync
    const body = (await res.json().catch(() => null)) as { description?: string | null } | null;
    await db().from("activities").update({ description: body?.description ?? "" }).eq("strava_id", a.id);
  }
}
