import { NextRequest } from "next/server";
import { safe } from "@/lib/db";
import { exchangeCode, syncStrava } from "@/lib/strava";
import { recordError } from "@/lib/errors";

// Strava redirects here after approval. Saves the tokens, backfills 45 days, returns to Activity.
export const GET = safe(async function GET(request: NextRequest) {
  const back = (q: string) => Response.redirect(new URL(`/activity?${q}`, request.nextUrl.origin).toString(), 302);
  const code = request.nextUrl.searchParams.get("code");
  const scope = request.nextUrl.searchParams.get("scope") ?? "";
  if (!code) return back("strava=cancelled");
  if (!scope.includes("activity:read")) return back("strava=needs-activity-access");
  try {
    await exchangeCode(code);
    await syncStrava(46);
    return back("strava=connected");
  } catch (e) {
    await recordError("server", "strava callback", e instanceof Error ? e.message : String(e));
    return back("strava=error");
  }
});
