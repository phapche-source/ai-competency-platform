import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL } from "./generate-items";

export const TRANSLATE_PROMPT_VERSION = "vthrive-translate-v1";

export type TranslateKind = "ui" | "item" | "task";

const Out = z.object({
  items: z.array(z.object({ key: z.string(), text: z.string() })),
});

const GLOSSARY = `Keep these terms consistent: "V-THRIVE", "AIVAC", "USAII", "AI", level codes L1–L5, population codes, "M" (theory score) stay as they are.`;

const RULES: Record<TranslateKind, string> = {
  ui: `You translate the interface of an online exam website (AI competency certification, AIVAC Vietnam).
- Translate each string naturally and concisely for that interface; keep the tone polite and clear.
- Keep every placeholder in curly braces exactly as written, e.g. {n}, {total}, {level}, {msg}.
- Keep symbols, arrows, emoji and punctuation such as "←", "→", "☆", "★", "·", "…".
- Keep names of laws (e.g. "Decree 13/2023/ND-CP"), brands and file types unchanged.`,
  item: `You translate questions of a high-stakes, psychometrically calibrated AI competency exam.
- Preserve the exact meaning, difficulty and scope of each stem and option. Do not add hints, explanations or emphasis.
- Do not make the correct answer easier to spot: keep options parallel in length, grammar and specificity, exactly as in the source.
- Keep capitalised negations (e.g. NOT, EXCEPT) emphasised in the target language's usual way.
- Keep blanks such as "______", numbers, code, URLs, product names and AI tool names unchanged.
- Use standard technical terminology of the target language for AI concepts.`,
  task: `You translate hands-on practical exam tasks of an AI competency certification.
- Preserve the exact requirements, constraints, deliverables and prohibited actions; do not add or drop anything.
- Keep numbers, file types, tool names, URLs and line breaks / list structure.`,
};

/**
 * Translate a batch of English source strings into one language.
 * Returns { key: translated }; keys the model drops are simply missing.
 */
export async function translateBatch(
  kind: TranslateKind,
  target: string,
  source: Record<string, string>,
): Promise<{ out: Record<string, string>; model: string }> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("NO_KEY");
  const entries = Object.entries(source).filter(([, v]) => v && v.trim());
  if (!entries.length) return { out: {}, model: AI_MODEL };
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 32000,
    thinking: { type: "adaptive" },
    output_config: { effort: kind === "ui" ? "low" : "medium", format: betaZodOutputFormat(Out) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: `${RULES[kind]}\n${GLOSSARY}\nTarget language: ${target}. Return one entry per input key, with the same key, containing only the translation.`,
    messages: [{
      role: "user",
      content: `Translate into ${target}:\n${JSON.stringify(Object.fromEntries(entries), null, 1)}`,
    }],
  });
  if (response.stop_reason === "refusal") throw new Error("REFUSED");
  if (response.stop_reason === "max_tokens") throw new Error("TOO_LONG");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("BAD_FORMAT");
  const allowed = new Set(entries.map(([k]) => k));
  const out: Record<string, string> = {};
  for (const { key, text } of parsed.items) if (allowed.has(key) && text.trim()) out[key] = text.trim();
  return { out, model: response.model };
}

/** Placeholders like {n} that the source has but the translation lost. */
export function lostPlaceholders(src: string, tr: string): string[] {
  const want = src.match(/\{[a-zA-Z]+\}/g) ?? [];
  return want.filter((p) => !tr.includes(p));
}
