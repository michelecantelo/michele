// Single-user auth: a passcode exchanges for a signed, long-lived httpOnly cookie.
// Uses Web Crypto so it works in both the proxy and route handlers.

export const COOKIE_NAME = "michele_session";
const MAX_AGE_DAYS = 365;

function secret(): string {
  const s = process.env.APP_SECRET;
  if (!s || s.length < 16) throw new Error("APP_SECRET env var missing or too short (use 32+ random characters)");
  return s;
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Buffer.from(sig).toString("base64url");
}

export async function makeSessionToken(): Promise<string> {
  const exp = Date.now() + MAX_AGE_DAYS * 86400_000;
  const payload = `v1.${exp}`;
  return `${payload}.${await hmac(payload)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [v, exp, sig] = parts;
  if (v !== "v1" || Number(exp) < Date.now()) return false;
  const expected = await hmac(`${v}.${exp}`);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

export const SESSION_MAX_AGE_SECONDS = MAX_AGE_DAYS * 86400;
