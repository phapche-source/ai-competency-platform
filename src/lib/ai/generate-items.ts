import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { PromptTemplate } from "./templates";

export const AI_MODEL = "claude-opus-5-5";
export const PROMPT_VERSION = "vthrive-mcq-gen-v2";

const OptionSchema = z.object({
  key: z.enum(["A", "B", "C", "D"]),
  text_en: z.string(),
  text_vi: z.string(),
  why_en: z.string().describe("Why this option is correct, or the misconception it targets"),
});

const ItemSchema = z.object({
  stem_en: z.string(),
  stem_vi: z.string(),
  options: z.array(OptionSchema).describe("Exactly four options A, B, C, D"),
  correct: z.enum(["A", "B", "C", "D"]),
  rationale_en: z.string(),
  rationale_vi: z.string(),
  cognitive_demand: z.enum(["REMEMBER", "UNDERSTAND", "APPLY", "ANALYZE", "EVALUATE", "CREATE"]),
  self_check: z.object({
    single_best_answer: z.boolean(),
    fits_level: z.boolean(),
    fits_population_context: z.boolean(),
    no_brand_dependency: z.boolean(),
    notes: z.string(),
  }),
});

const OutputSchema = z.object({ items: z.array(ItemSchema) });
export type GeneratedItem = z.infer<typeof ItemSchema>;

export type GenerationSpec = {
  population: { code: string; nameEn: string; nameVi: string; description: string | null };
  domain: { code: string; nameEn: string; focusEn: string };
  competency: { code: string; nameEn: string; descriptorEn: string };
  level: { code: string; nameEn: string; descriptorEn: string };
  difficulty: "EASY" | "MEDIUM" | "HARD";
  count: number;
  examples: { stem: string; correct: string }[];
  avoidStems: string[];
  instruction?: string;
  template?: PromptTemplate;
};

const SYSTEM = `You are a senior item writer for the V-THRIVE AI Competency Framework for Vietnam (version 1.2), \
developed by the United States Artificial Intelligence Institute (USAII) with AIVAC Vietnam. \
You write theory-stage multiple-choice questions for a high-stakes certification.

Framework facts you must respect:
- 6 population frameworks (F1 school learners, F2 university students, F3 university lecturers, F4 vocational and continuing-education learners, F5 vocational and continuing-education teachers and trainers, F6 education managers and leaders). Context, roles and scenarios must fit the population; results are not transferable across frameworks.
- 8 domains, 24 competencies, 5 levels (L1 AI-Foundational, L2 AI-Aware, L3 AI-Enabled, L4 AI-Capable, L5 AI-Leading).
- The theory stage measures knowledge, reasoning, judgment and conceptual understanding; the theory score only sets the highest practical level a candidate may attempt.
- Difficulty is independent of level: an L1 item can be Hard, an L4 item can be Easy.

Item-writing rules:
- One single best answer and three plausible distractors that each target a real misconception. No "all/none of the above", no trick wording, no negative stems unless the word NOT is capitalised.
- Options of similar length and grammatical form; the key must not be guessable from length or wording. The correct option must NOT be the longest option; make at least one distractor as long as or longer than the key.
- Spread the correct answer across positions A–D; do not favour one letter.
- Vendor-neutral: never require knowledge of one brand's menus or prices. Naming a well-known tool as an example is fine.
- Vietnamese context where natural (Vietnamese schools, institutions, laws such as the Personal Data Protection Law), without political content.
- Respect privacy and child safety; never include real personal data.
- Write the English version as the source and a faithful, natural Vietnamese translation (not word-for-word).
- Every item must be different in situation and tested idea from the others and from the stems listed under "avoid".
- Fill self_check honestly; set a flag false and explain in notes if you are not sure.`;

export async function generateItems(spec: GenerationSpec): Promise<{ items: GeneratedItem[]; usage: unknown; model: string }> {
  const client = new Anthropic();
  const user = [
    `Write ${spec.count} theory MCQ(s) for this blueprint cell:`,
    `- Population: ${spec.population.code} ${spec.population.nameEn} (${spec.population.nameVi})${spec.population.description ? ` — ${spec.population.description}` : ""}`,
    `- Domain: ${spec.domain.code} ${spec.domain.nameEn} — outcome intent: ${spec.domain.focusEn}`,
    `- Competency: ${spec.competency.code} ${spec.competency.nameEn} — ${spec.competency.descriptorEn}`,
    `- Level: ${spec.level.code} ${spec.level.nameEn} — ${spec.level.descriptorEn}`,
    `- Difficulty: ${spec.difficulty}`,
    spec.examples.length ? `\nApproved-style examples from the same framework (match tone and length, do not copy):\n${spec.examples.map((e, i) => `${i + 1}. ${e.stem} [key ${e.correct}]`).join("\n")}` : "",
    spec.avoidStems.length ? `\nAvoid: stems already in the bank for this cell:\n${spec.avoidStems.map((s) => `- ${s}`).join("\n")}` : "",
    spec.template ? `\nItem template "${spec.template.name.en}" (follow it):\n${spec.template.instruction}` : "",
    spec.instruction ? `\nAdditional instruction from the item author: ${spec.instruction}` : "",
  ].filter(Boolean).join("\n");

  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: betaZodOutputFormat(OutputSchema) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    messages: [{ role: "user", content: user }],
  });

  if (response.stop_reason === "refusal") throw new Error("Mô hình AI từ chối yêu cầu này. Hãy chỉnh lại hướng dẫn.");
  if (response.stop_reason === "max_tokens") throw new Error("Kết quả quá dài, hãy giảm số câu mỗi lần.");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("AI trả về sai định dạng, hãy thử lại.");

  const items = parsed.items.filter(
    (it) => it.options.length === 4 && new Set(it.options.map((o) => o.key)).size === 4 && it.options.some((o) => o.key === it.correct),
  );
  return { items, usage: response.usage, model: response.model };
}
