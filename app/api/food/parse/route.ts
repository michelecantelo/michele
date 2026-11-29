import { db, bad, safe } from "@/lib/db";
import { getSettings } from "@/lib/data";
import { matchUsual, parseWithClaude, Usual } from "@/lib/parse";

export const maxDuration = 60;

export const POST = safe(async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const image =
    body?.image && typeof body.image.data === "string" && ["image/jpeg", "image/png", "image/webp"].includes(body.image.media_type)
      ? { data: body.image.data as string, media_type: body.image.media_type as "image/jpeg" | "image/png" | "image/webp" }
      : undefined;
  if (image && image.data.length > 6_000_000) return bad("that photo is too big, try again");
  if (!text && !image) return bad("tell me what you ate first");

  const [{ data: usuals, error }, settings] = await Promise.all([
    db().from("usuals").select("id, name, items, totals"),
    getSettings(),
  ]);
  if (error) return bad(error.message, 500);

  const hit = !body.followUp && !image && matchUsual(text, usuals as Usual[]);
  if (hit) {
    return Response.json({
      kind: "result",
      items: hit.items,
      totals: hit.totals,
      assumptions: [],
      usual_id: hit.id,
      source: "usual",
    });
  }

  try {
    const result = await parseWithClaude(text, settings.pantry, usuals as Usual[], body.followUp, image);
    return Response.json(result);
  } catch (e) {
    return bad(e instanceof Error ? e.message : "something went wrong", 502);
  }
});
