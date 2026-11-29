import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { safe, supabaseUrl } from "@/lib/db";

type Check = { name: string; ok: boolean; detail: string };

// Tests every connection the app depends on. Never returns secret values, only whether they work.
export const GET = safe(async function GET() {
  const checks: Check[] = [];
  const env = (k: string) => process.env[k]?.trim();

  // 1. Environment variables present (and obvious paste mistakes)
  for (const k of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ANTHROPIC_API_KEY", "APP_PASSCODE", "APP_SECRET", "HEALTH_TOKEN", "STRAVA_CLIENT_ID", "STRAVA_CLIENT_SECRET"]) {
    const v = process.env[k];
    let detail = v ? "set" : "missing";
    let ok = !!v;
    if (v && v !== v.trim()) {
      ok = false;
      detail = "has extra spaces or a line break at the start/end";
    }
    if (k === "APP_SECRET" && v && v.trim().length < 32) detail = "set, but shorter than 32 characters";
    checks.push({ name: `env ${k}`, ok, detail });
  }
  const rawUrl = env("SUPABASE_URL");
  const url = supabaseUrl();
  if (rawUrl && rawUrl !== url) checks.push({ name: "SUPABASE_URL cleanup", ok: true, detail: "had a trailing slash or /rest/v1; the app strips it automatically" });
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) {
    checks.push({ name: "SUPABASE_URL format", ok: false, detail: `expected https://xxxx.supabase.co with nothing after it, got ${url.replace(/^(https:\/\/[^.]{0,6}).*?(\.supabase\.co)?(\/.*)?$/, "$1…$2$3")}` });
  }

  // 2. Supabase: can we read each table?
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (url && key) {
    const sb = createClient(url, key, { auth: { persistSession: false } });
    for (const t of ["settings", "targets", "usuals", "quick_log_options", "food_entries", "quick_logs", "daily_health", "error_log", "activities", "hobbies", "hobby_logs", "strava_tokens"]) {
      try {
        const { error, count } = await sb.from(t).select("*", { count: "exact", head: true });
        checks.push({
          name: `database table ${t}`,
          ok: !error,
          detail: error ? `${error.message}${error.hint ? ` (${error.hint})` : ""}${error.code === "42P01" ? " — run its SQL file in Supabase" : ""}` : `ok, ${count ?? 0} rows`,
        });
      } catch (e) {
        checks.push({ name: `database table ${t}`, ok: false, detail: e instanceof Error ? e.message : String(e) });
        break; // connection-level failure; the rest will fail the same way
      }
    }
  }

  // 3. Anthropic: is the key valid and does the model exist? (free call, no tokens used)
  const ak = env("ANTHROPIC_API_KEY");
  if (ak) {
    const model = env("ANTHROPIC_MODEL") || "claude-sonnet-5-5";
    try {
      const client = new Anthropic({ apiKey: ak });
      await client.models.retrieve(model);
      checks.push({ name: "Anthropic key + model", ok: true, detail: `ok (${model})` });
    } catch (e) {
      const status = (e as { status?: number }).status;
      const hint =
        status === 401 ? "key rejected, re-copy ANTHROPIC_API_KEY" : status === 404 ? `model "${model}" not found, fix or delete ANTHROPIC_MODEL` : "";
      checks.push({ name: "Anthropic key + model", ok: false, detail: `${e instanceof Error ? e.message : String(e)}${hint ? ` — ${hint}` : ""}` });
    }
  }

  return Response.json({ checks, at: new Date().toISOString() });
});
