import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { addNutrients, NUTRIENTS, Nutrients } from "@/lib/nutrients";

export type Item = { name: string; portion: string; nutrients: Nutrients };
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
  return usuals.find((u) => norm(u.name) === t) ?? null;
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

Nutrient values describe the portion consumed. Include micronutrients when you can reasonably estimate them; omit ones you cannot (do not use 0 for unknown). Keep the tone of questions light and friendly, lowercase is fine.`;
}

export async function parseWithClaude(
  text: string,
  pantry: string,
  usuals: Usual[],
  followUp?: { question: string; answer: string },
): Promise<ParseResult> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: text }];
  if (followUp) {
    messages.push({ role: "assistant", content: followUp.question });
    messages.push({ role: "user", content: `${followUp.answer}. Please log it now.` });
  }
  const res = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
    max_tokens: 2000,
    system: [{ type: "text", text: systemPrompt(pantry, usuals), cache_control: { type: "ephemeral" } }],
    tools: [TOOL],
    tool_choice: { type: "tool", name: "record_meal" },
    messages,
  });
  const block = res.content.find((b) => b.type === "tool_use");
  if (!block || block.type !== "tool_use") throw new Error("No structured result from Claude");
  const input = block.input as Record<string, unknown>;
  const question = typeof input.question === "string" ? input.question : "";
  if (input.action === "ask" && question && !followUp) {
    return { kind: "question", question, options: asArray(input.options).map(String) };
  }
  const items = cleanItems(input.items);
  if (!items.length) throw new Error("Couldn't read that meal, try rephrasing?");
  return { kind: "result", items, totals: totalsOf(items), assumptions: asArray(input.assumptions).map(String), source: "claude" };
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
      return { name: i.name, portion: typeof i.portion === "string" ? i.portion : "", nutrients };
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
