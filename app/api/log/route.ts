import { db, bad, safe } from "@/lib/db";
import { recordError } from "@/lib/errors";

// POST: the browser reports a crash or failed request. GET: recent errors for Settings > Diagnostics.
export const POST = safe(async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b?.message) return bad("missing message");
  await recordError("browser", String(b.where ?? "app"), String(b.message), b.detail ? String(b.detail) : undefined);
  return Response.json({ ok: true });
});

export const GET = safe(async function GET() {
  const { data, error } = await db().from("error_log").select("*").order("at", { ascending: false }).limit(25);
  if (error) return Response.json({ rows: [], note: error.code === "42P01" ? "error_log table not created yet (run 003_error_log.sql)" : error.message });
  return Response.json({ rows: data });
});
