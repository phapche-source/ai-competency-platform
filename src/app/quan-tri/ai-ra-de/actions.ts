"use server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { requireRole, BANK_EDITORS } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { loadFramework } from "@/lib/framework";
import { generateItems, AI_MODEL, PROMPT_VERSION, type GeneratedItem } from "@/lib/ai/generate-items";
import { checkItem, type QualityFlag } from "@/lib/ai/quality";
import { loadTemplates } from "@/lib/ai/template-store";
import { templateTag } from "@/lib/ai/templates";
import { getT } from "@/i18n/server";

const SpecInput = z.object({
  population: z.enum(["F1", "F2", "F3", "F4", "F5", "F6"]),
  competency: z.string().regex(/^D[1-8]\.[1-3]$/),
  level: z.coerce.number().int().min(1).max(5),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  count: z.coerce.number().int().min(1).max(5),
  instruction: z.string().max(1000).optional(),
  template: z.string().max(80).optional(),
});
export type SpecValues = z.infer<typeof SpecInput>;

export type GenerateState = {
  error?: string;
  spec?: SpecValues;
  items?: (GeneratedItem & { quality: { flags: QualityFlag[]; maxSimilarity: number } })[];
  cell?: { formNeeds: number; bankHas: number };
  saved?: { codes: string[]; failed: string[] };
};

async function cellContext(spec: SpecValues) {
  const db = await createUserClient();
  const domain = spec.competency.slice(0, 2);
  const [{ data: bp }, { data: bank }] = await Promise.all([
    db.from("blueprints").select("id").eq("blueprint_code", `VT-THEORY-2026-${spec.population}`).maybeSingle(),
    db.from("items").select("item_code,stem,answer_key,competency_code,status")
      .eq("population_framework_code", spec.population).eq("domain_code", domain)
      .eq("target_level", spec.level).eq("difficulty_class", spec.difficulty).limit(200),
  ]);
  let formNeeds = 0;
  if (bp) {
    const { data: cells } = await db.from("blueprint_cells").select("item_count")
      .eq("blueprint_id", bp.id).eq("domain_code", domain).eq("level_order", spec.level).eq("difficulty_class", spec.difficulty);
    formNeeds = (cells ?? []).reduce((s, c) => s + (c.item_count ?? 0), 0);
  }
  const stems = (bank ?? []).map((i) => ({
    stem: (i.stem as { en?: string; vi?: string })?.en ?? (i.stem as { vi?: string })?.vi ?? "",
    correct: ((i.answer_key as { correct?: string[] })?.correct ?? []).join(","),
    competency: i.competency_code as string,
  }));
  return { formNeeds, bankHas: stems.length, stems };
}

export async function generateAction(_prev: GenerateState | undefined, form: FormData): Promise<GenerateState> {
  await requireRole(BANK_EDITORS);
  const { t } = await getT();
  if (!process.env.ANTHROPIC_API_KEY) return { error: t("admin.aiNoKey") };
  const parsed = SpecInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: t("admin.aiBadSpec") };
  const spec = parsed.data;

  const fw = await loadFramework();
  const population = fw.populations.find((p) => p.code === spec.population)!;
  const competency = fw.competencies.find((c) => c.code === spec.competency);
  const domain = fw.domains.find((d) => d.code === spec.competency.slice(0, 2));
  const level = fw.levels.find((l) => l.order === spec.level);
  if (!competency || !domain || !level) return { error: t("admin.aiBadSpec") };
  const template = spec.template ? (await loadTemplates()).find((x) => templateTag(x) === spec.template) : undefined;

  const ctx = await cellContext(spec);
  try {
    const { items } = await generateItems({
      population: { code: population.code, nameEn: population.name.en, nameVi: population.name.vi, description: population.description },
      domain: { code: domain.code, nameEn: domain.name.en, focusEn: domain.focus.en },
      competency: { code: competency.code, nameEn: competency.name.en, descriptorEn: competency.descriptor.en },
      level: { code: level.code, nameEn: level.name.en, descriptorEn: level.descriptor.en },
      difficulty: spec.difficulty,
      count: spec.count,
      examples: ctx.stems.filter((s) => s.competency === spec.competency).slice(0, 3),
      avoidStems: ctx.stems.map((s) => s.stem).slice(0, 40),
      instruction: spec.instruction,
      template,
    });
    const bankStems = ctx.stems.map((s) => s.stem);
    const checked = items.map((it) => ({ ...it, quality: checkItem(it, bankStems) }));
    return { spec, items: checked, cell: { formNeeds: ctx.formNeeds, bankHas: ctx.bankHas } };
  } catch (e) {
    return { spec, error: e instanceof Error ? e.message : t("admin.aiFailed") };
  }
}

const SaveInput = z.object({
  spec: SpecInput,
  items: z.array(z.object({
    stem_en: z.string().min(5), stem_vi: z.string().min(5),
    options: z.array(z.object({ key: z.enum(["A", "B", "C", "D"]), text_en: z.string().min(1), text_vi: z.string().min(1), why_en: z.string() })).length(4),
    correct: z.enum(["A", "B", "C", "D"]),
    rationale_en: z.string(), rationale_vi: z.string(),
    cognitive_demand: z.string(),
    self_check: z.object({ notes: z.string() }).passthrough(),
  })).min(1).max(5),
});

export async function saveGeneratedAction(payload: string): Promise<GenerateState> {
  const user = await requireRole(BANK_EDITORS);
  const parsed = SaveInput.safeParse(JSON.parse(payload));
  if (!parsed.success) return { error: "Dữ liệu câu hỏi không hợp lệ." };
  const { spec, items } = parsed.data;
  const db = await createUserClient();

  const { data: track } = await db.from("tracks").select("id").eq("code", spec.population).single();
  const { data: fv } = track ? await db.from("framework_versions").select("id").eq("track_id", track.id).order("created_at", { ascending: false }).limit(1).single() : { data: null };
  if (!track || !fv) return { error: `Track ${spec.population} chưa có framework version.` };

  const codes: string[] = [];
  const failed: string[] = [];
  for (const it of items) {
    const itemCode = `VT-${spec.population}-AI-${spec.competency}-L${spec.level}-${spec.difficulty[0]}-${randomBytes(3).toString("hex").toUpperCase()}`;
    const { data: row, error } = await db.from("items").insert({
      item_code: itemCode,
      track_id: track.id,
      framework_version_id: fv.id,
      population_framework_code: spec.population,
      domain_code: spec.competency.slice(0, 2),
      competency_code: spec.competency,
      target_level: spec.level,
      difficulty_class: spec.difficulty,
      item_type: "mcq",
      item_kind: "THEORY_MCQ",
      stem: { en: it.stem_en, vi: it.stem_vi },
      options: it.options.map((o) => ({ key: o.key, text: { en: o.text_en, vi: o.text_vi }, rationale: { en: o.why_en } })),
      answer_key: { correct: [it.correct] },
      rationale: { en: it.rationale_en, vi: it.rationale_vi },
      cognitive_demand: it.cognitive_demand,
      usage_scope: "assessment",
      source_type: "AI_ASSISTED_AUTHORING",
      source_language: "en",
      source_language_status: "UNVERIFIED",
      source_license: "AIVAC (AI-assisted, human review required)",
      human_review_required: true,
      est_time_seconds: 75,
      author_id: user.id,
      authored_by: user.id,
      note: `AI soạn nháp (${AI_MODEL}); cần phản biện chuyên môn, ngôn ngữ và đo lường trước khi dùng.`,
    }).select("id").single();
    if (error || !row) { failed.push(`${itemCode}: ${error?.message ?? "lỗi"}`); continue; }
    codes.push(itemCode);
    await db.from("vthrive_ai_authoring_log").insert({
      item_id: row.id, item_code: itemCode, mode: "GENERATE", generated_by_user: user.id,
      provider: "ANTHROPIC", model: AI_MODEL, prompt_template_version: spec.template ? `${PROMPT_VERSION}+${spec.template}` : PROMPT_VERSION,
      population_code: spec.population, domain_code: spec.competency.slice(0, 2), competency_code: spec.competency,
      target_level: spec.level, item_type: "mcq", blueprint_code: `VT-THEORY-2026-${spec.population}`,
      user_instruction: spec.instruction ?? null, ai_output: it, disposition: "ACCEPTED_AS_DRAFT",
      accepted_by: user.id, accepted_at: new Date().toISOString(),
    }).then(() => undefined, () => undefined);
  }
  return { spec, saved: { codes, failed } };
}
