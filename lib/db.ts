import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { recordError } from "@/lib/errors";

// Server-only client with the service role key. Row Level Security is on with no public
// policies, so the database is unreachable except through this server.
let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (client) return client;
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

// Accept common paste variants: trailing slash, "/rest/v1", stray spaces.
export function supabaseUrl(): string | undefined {
  const raw = process.env.SUPABASE_URL?.trim();
  if (!raw) return undefined;
  return raw.replace(/\/+$/, "").replace(/\/rest\/v1$/, "").replace(/\/+$/, "");
}

export function bad(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export function isDate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

// Wrap a route handler so unexpected errors come back as {error: "<real message>"} instead of a
// blank 500, and every server-side failure (thrown or returned as 5xx) is recorded.
export function safe<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    // Always run at request time: this is live personal data, never build-time output.
    await connection();
    const req = args[0] as Request | undefined;
    const where = req?.url ? `${req.method} ${new URL(req.url).pathname}` : "api";
    try {
      const res = await fn(...args);
      if (res.status >= 500) {
        const body = await res.clone().json().catch(() => ({}));
        await recordError("server", where, (body as { error?: string }).error ?? `status ${res.status}`);
      }
      return res;
    } catch (e) {
      unstable_rethrow(e); // let Next.js handle its own internal signals
      const err = e as { message?: string; code?: string; details?: string; hint?: string; stack?: string };
      const msg = [err?.message, err?.details, err?.hint].filter(Boolean).join(" · ") || String(e);
      await recordError("server", where, msg, err?.stack);
      return Response.json({ error: `server error: ${msg}` }, { status: 500 });
    }
  };
}
