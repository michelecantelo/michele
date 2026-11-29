import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { COOKIE_NAME, verifySessionToken } from "@/lib/auth";

// Every page and API route requires the session cookie, except login and static app assets.
export async function proxy(request: NextRequest) {
  const ok = await verifySessionToken(request.cookies.get(COOKIE_NAME)?.value);
  if (ok) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "not signed in" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!login|api/login|api/health|_next/static|_next/image|manifest.webmanifest|icon|apple-icon|favicon.ico|icons/).*)"],
};
