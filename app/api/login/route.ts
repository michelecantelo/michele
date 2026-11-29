import { cookies } from "next/headers";
import { COOKIE_NAME, makeSessionToken, SESSION_MAX_AGE_SECONDS } from "@/lib/auth";

export async function POST(request: Request) {
  const { passcode } = await request.json().catch(() => ({}));
  const expected = process.env.APP_PASSCODE;
  if (!expected) return Response.json({ error: "APP_PASSCODE is not set" }, { status: 500 });
  if (typeof passcode !== "string" || passcode !== expected) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return Response.json({ error: "wrong passcode" }, { status: 401 });
  }
  (await cookies()).set(COOKIE_NAME, await makeSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return Response.json({ ok: true });
}
