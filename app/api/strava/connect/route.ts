import { NextRequest } from "next/server";
import { bad, safe } from "@/lib/db";
import { publicOrigin, stravaConfigured } from "@/lib/strava";
import { recordError } from "@/lib/errors";

// Sends Michele to Strava to approve read access; Strava returns to /api/strava/callback.
export const GET = safe(async function GET(request: NextRequest) {
  if (!stravaConfigured()) return bad("Add STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET in Vercel first", 500);
  const callback = `${publicOrigin(request)}/api/strava/callback`;
  // Logged so a "redirect_uri invalid" from Strava can be compared to the callback domain setting.
  await recordError("server", "strava connect (info)", `redirect_uri sent to Strava: ${callback} (nextUrl origin: ${request.nextUrl.origin})`);
  const url = new URL("https://www.strava.com/oauth/authorize");
  url.searchParams.set("client_id", process.env.STRAVA_CLIENT_ID!.trim());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", callback);
  url.searchParams.set("approval_prompt", "auto");
  url.searchParams.set("scope", "read,activity:read_all");
  return Response.redirect(url.toString(), 302);
});
