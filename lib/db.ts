import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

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
