import "server-only";
import { createClient } from "@supabase/supabase-js";

// Best-effort error recording. Always prints to Vercel's logs; also saves to the error_log table
// when the database is reachable. Never throws (logging must not cause new errors).
export async function recordError(source: "server" | "browser", where: string, message: string, detail?: string) {
  console.error(`[michele:${source}] ${where}: ${message}${detail ? `\n${detail}` : ""}`);
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return;
  try {
    const client = createClient(url, key, { auth: { persistSession: false } });
    await client.from("error_log").insert({
      source,
      where_: where.slice(0, 200),
      message: message.slice(0, 2000),
      detail: detail?.slice(0, 8000) ?? null,
    });
  } catch {
    /* database unreachable: the console line above is the record */
  }
}
