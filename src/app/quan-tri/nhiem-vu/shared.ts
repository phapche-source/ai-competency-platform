export const TASK_VIEW = ["ITEM_AUTHOR", "SME_REVIEWER", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER", "TECH_LEAD", "EXAM_OPS", "CHIEF_RATER", "SECURITY_REVIEWER", "EXAM_BOARD"];
export const TASK_EDIT = ["ITEM_AUTHOR", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "SME_REVIEWER", "TECH_LEAD"];
export const POPULATIONS = ["F1", "F2", "F3", "F4", "F5", "F6"];

export type Need = { population: string; level: string; component: string; need: number; marks: number; draft: number; active: number };
export type TaskRow = {
  id: string; task_code: string; level: string; component: string | null; populations: string[]; title_vi: string | null; title_en: string | null;
  status: string; version: number; usage_scope: string; criteria: number; used: boolean;
};
export type RubricStep = { score: number; descriptor: string };
export type RubricCriterion = { title: string; is_critical: boolean; levels: RubricStep[] };
export type TaskDetail = {
  id: string; task_code: string; version: number; status: string; level_code: string; component_type: string | null; population_codes: string[]; domain_codes: string[];
  title_vi: string; title_en: string; scenario_vi: string; scenario_en: string; expected_outputs: string; permitted_ai_tools: string[];
  prohibited_actions: string; verification_rules: string; duration_text: string | null; usage_scope: string;
  used: boolean; mine: boolean; next: { to: string; role: string; allowed: boolean }[]; criteria: (RubricCriterion & { weight: number })[];
};
/** What the editor sends to app_practical_task_save. */
export type TaskPayload = Pick<TaskDetail, "level_code" | "population_codes" | "domain_codes" | "title_vi" | "title_en" | "scenario_vi" | "scenario_en"
  | "expected_outputs" | "permitted_ai_tools" | "prohibited_actions" | "verification_rules"> & {
  id: string | null; component_type: string; duration_text: string; criteria: RubricCriterion[];
};
