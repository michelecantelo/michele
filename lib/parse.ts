import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { addNutrients, NUTRIENTS, Nutrients } from "@/lib/nutrients";

export type Item = { name: string; portion: string; nutrients: Nutrients; fluid_oz?: number };
export type Usual = { id: string; name: string; items: Item[]; totals: Nutrients };

export type ParseResult =
  | { kind: "result"; items: Item[]; totals: Nutrients; assumptions: string[]; usual_id?: string; source: "usual" | "claude" }
  | { kind: "question"; question: string; options: string[] };

const norm = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\b(my|the|a|usual|usuals)\b/g, " ").replace(/\s+/g, " ").trim();

// A message that is just a usual's name ("protein shake", "my usual protein shake") needs no Claude call.
export function matchUsual(text: string, usuals: Usual[]): Usual | null {
  const t = norm(text);
  if (!t) return null;
  const exact = usuals.find((u) => norm(u.name) === t);
  if (exact) return exact;
  // Forgive small typos ("protein shale"): allow 1 edit for short names, 2 for longer ones.
  let best: { u: Usual; d: number } | null = null;
  for (const u of usuals) {
    const n = norm(u.name);
    const allowed = n.length <= 6 ? 0 : n.length <= 12 ? 1 : 2;
    const d = editDistance(t, n);
    if (d <= allowed && (!best || d < best.d)) best = { u, d };
  }
  return best?.u ?? null;
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

export function totalsOf(items: Item[]): Nutrients {
  return items.reduce<Nutrients>((acc, i) => addNutrients(acc, i.nutrients), {});
}

const nutrientProps = Object.fromEntries(
  NUTRIENTS.map((n) => [n.key, { type: "number", description: `${n.label} (${n.unit})` }]),
);

const TOOL: Anthropic.Tool = {
  name: "record_meal",
  description: "Record the meal as itemized nutrition estimates, or ask ONE clarifying question if truly needed.",
  input_schema: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["log", "ask"] },
      question: { type: "string", description: "Only when action=ask. One short, friendly question." },
      options: {
        type: "array",
        items: { type: "string" },
        description: "Only when action=ask. 2 to 5 short tap-to-answer options.",
      },
      items: {
        type: "array",
        description: "Only when action=log. One entry per food or drink.",
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: "Specific name incl. brand/version if known, e.g. 'Oatly oat milk latte'" },
            portion: { type: "string", description: "Portion consumed, e.g. '12 oz', '1 slice (40 g)'" },
            fluid_oz: {
              type: "number",
              description: "Fluid ounces of non-alcoholic drink in this item (water, sparkling water, coffee, tea, milk, juice, smoothies, shakes made with water or milk). 0 for solid food, soup and alcohol.",
            },
            nutrients: {
              type: "object",
              properties: nutrientProps,
              required: ["calories", "protein_g", "carbs_g", "fat_g", "fiber_g", "sat_fat_g"],
            },
          },
          required: ["name", "portion", "nutrients"],
        },
      },
      assumptions: {
        type: "array",
        items: { type: "string" },
        description: "Short notes on assumptions made, e.g. 'assumed 1 tbsp olive oil'. Shown to the user.",
      },
    },
    required: ["action"],
  },
};

function systemPrompt(pantry: string, usuals: Usual[]): string {
  const usualList = usuals.length
    ? usuals.map((u) => `- ${u.name}: ${u.items.map((i) => `${i.name} (${i.portion})`).join("; ")} -> ${JSON.stringify(u.totals)}`).join("\n")
    : "(none yet)";
  return `You estimate nutrition for Michele's food log. She is vegetarian and never eats eggs.

Be decisive. Log without asking whenever you reasonably can:
- Assume standard portions and typical recipes. Land in the MIDDLE of the plausible range unless she says it was leaner or heavier.
- List every meaningful assumption in "assumptions" so she can fix it.
- Never ask about small details (a splash of milk, a pinch of salt, the brand of a staple).

Her exceptions to "standard":
- Dairy (milk, cheese, yogurt, butter, cream): she is sometimes dairy-free. If she did not say which, and her pantry below does not give one clear usual, ASK once with options like "regular" and the dairy-free versions from her pantry (or common ones such as oat or almond).
- Home-cooked food that normally contains gluten (bread, pasta, flour, tortillas, baked goods): assume a gluten-free substitute. Use the exact product if she names it or the pantry gives one clear usual; otherwise use a typical GF version and note it in assumptions.
- Restaurant or store-bought prepared food: regular versions unless she says otherwise.
- Never assume eggs in any recipe.

Ask a question ONLY when the answer would change the estimate a lot (no clear ingredients like "a smoothie", an unfamiliar restaurant dish, a portion that could be 1 or 4 servings, or the dairy rule above). At most one question. Give 2 to 5 short options. If she already answered a question, log right away.

Her pantry and cooking notes (follow these; when an item lists one clear usual, use it without asking; when it lists several with no clear usual, ask using exactly those options):
${pantry.trim() || "(empty)"}

Her saved usual meals (reuse these exact values when she references one, adjusting only what she changed, e.g. "2 scoops"):
${usualList}

Photos: she may send a photo of a meal or of a nutrition label, sometimes with a note.
- Meal photo: identify each food, estimate portions from what's visible (plate size, utensils) landing mid-range, and list what you assumed. Her dairy/gluten/egg rules and pantry still apply, and her note wins over what the photo suggests.
- Nutrition label: read the exact values per serving from the label (name it by brand/product if visible). Assume 1 serving unless she says otherwise; put "1 serving per label" in assumptions. Include every nutrient the label lists that we track.
- If the photo is too blurry or unclear to identify the food at all, ask one short question.

ALWAYS respond by calling the record_meal tool exactly once. Never reply with plain text.

For drinks, set fluid_oz to the liquid volume so it counts toward her water (never for alcohol).

Nutrient values describe the portion consumed. Include micronutrients when you can reasonably estimate them; omit ones you cannot (do not use 0 for unknown). Keep the tone of questions light and friendly, lowercase is fine.`;
}

export async function parseWithClaude(
  text: string,
  pantry: string,
  usuals: Usual[],
  followUp?: { question: string; answer: string },
  image?: { data: string; media_type: "image/jpeg" | "image/png" | "image/webp" },
): Promise<ParseResult> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const first: Anthropic.MessageParam["content"] = image
    ? [
        { type: "image", source: { type: "base64", media_type: image.media_type, data: image.data } },
        { type: "text", text: text || "Log what's in this photo." },
      ]
    : text;
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: first }];
  if (followUp) {
    messages.push({ role: "assistant", content: followUp.question });
    messages.push({ role: "user", content: `${followUp.answer}. Please log it now.` });
  }
  const res = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
    max_tokens: 2000,
    system: [{ type: "text", text: systemPrompt(pantry, usuals), cache_control: { type: "ephemeral" } }],
    tools: [TOOL],
    // Some newer models reject forced tool use, so let the model choose and require it in the prompt.
    tool_choice: { type: "auto" },
    messages,
  });
  const input = extractResult(res.content);
  const question = typeof input.question === "string" ? input.question : "";
  if (input.action === "ask" && question && !followUp) {
    return { kind: "question", question, options: asArray(input.options).map(String) };
  }
  const items = cleanItems(input.items);
  if (!items.length) throw new Error("Couldn't read that meal, try rephrasing?");
  return { kind: "result", items, totals: totalsOf(items), assumptions: asArray(input.assumptions).map(String), source: "claude" };
}

// Prefer the tool call; fall back to JSON written in a text reply.
function extractResult(content: Anthropic.ContentBlock[]): Record<string, unknown> {
  const tool = content.find((b) => b.type === "tool_use");
  if (tool && tool.type === "tool_use") return tool.input as Record<string, unknown>;
  const text = content.map((b) => (b.type === "text" ? b.text : "")).join("\n");
  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    const parsed = safeJson(match[0]);
    if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
  }
  // A plain-text question is still useful: show it as a question with no preset options.
  if (text.trim()) return { action: "ask", question: text.trim().slice(0, 300), options: [] };
  throw new Error("No result from Claude, try again?");
}

// Models occasionally return nested values as JSON strings; accept both shapes.
function asArray(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function cleanItems(v: unknown): Item[] {
  return asArray(v)
    .map((raw) => {
      const i = (typeof raw === "string" ? safeJson(raw) : raw) as Record<string, unknown> | null;
      if (!i || typeof i.name !== "string") return null;
      const n = (typeof i.nutrients === "string" ? safeJson(i.nutrients) : i.nutrients) as Record<string, unknown> | null;
      const nutrients: Nutrients = {};
      for (const { key } of NUTRIENTS) {
        const val = Number(n?.[key]);
        if (n && n[key] !== undefined && n[key] !== null && isFinite(val)) nutrients[key] = val;
      }
      const fluid = Number(i.fluid_oz);
      return { name: i.name, portion: typeof i.portion === "string" ? i.portion : "", nutrients, ...(fluid > 0 && isFinite(fluid) && { fluid_oz: fluid }) };
    })
    .filter((i): i is Item => i !== null);
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
