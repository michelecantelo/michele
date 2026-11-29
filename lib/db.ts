import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";

// Server-only client with the service role key. Row Level Security is on with no public
// policies, so the database is unreachable except through this server.
let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

export function bad(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export function isDate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

// Wrap a route handler so unexpected errors come back as {error: "<real message>"} instead of a blank 500.
export function safe<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    // Always run at request time: this is live personal data, never build-time output.
    await connection();
    try {
      return await fn(...args);
    } catch (e) {
      unstable_rethrow(e); // let Next.js handle its own internal signals
      const err = e as { message?: string; code?: string; details?: string; hint?: string };
      const msg = [err?.message, err?.details, err?.hint].filter(Boolean).join(" · ") || String(e);
      console.error("route error:", e);
      return Response.json({ error: `server error: ${msg}` }, { status: 500 });
    }
  };
}
