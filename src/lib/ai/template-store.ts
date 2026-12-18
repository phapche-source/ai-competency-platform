import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import { BUILTIN_TEMPLATES, type PromptTemplate } from "./templates";

type Row = { template_code: string; version: number; name_vi: string; name_en: string; summary_vi: string | null; summary_en: string | null;
  populations: string[] | null; domains: string[] | null; instruction: string; needs_exhibit: boolean | null };

/** Built-in templates plus APPROVED custom templates from the database (if the table exists). */
export async function loadTemplates(): Promise<PromptTemplate[]> {
  const db = await createUserClient();
  const { data, error } = await db.from("ai_prompt_templates")
    .select("template_code,version,name_vi,name_en,summary_vi,summary_en,populations,domains,instruction,needs_exhibit")
    .eq("status", "APPROVED");
  if (error || !data) return BUILTIN_TEMPLATES;
  const custom: PromptTemplate[] = (data as Row[]).map((r) => ({
    id: r.template_code, version: r.version, source: "custom",
    name: { vi: r.name_vi, en: r.name_en }, summary: { vi: r.summary_vi ?? "", en: r.summary_en ?? "" },
    populations: r.populations ?? [], domains: r.domains ?? [], instruction: r.instruction, exhibit: !!r.needs_exhibit,
  }));
  return [...BUILTIN_TEMPLATES, ...custom];
}
