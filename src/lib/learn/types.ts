export const LEARN_EDITORS = ["PRODUCT_OWNER", "FRAMEWORK_OWNER", "ITEM_AUTHOR", "PSYCHOMETRIC_LEAD", "SME_REVIEWER", "ITEM_REVIEWER"];
export const LEARN_PUBLISHERS = ["PRODUCT_OWNER", "FRAMEWORK_OWNER", "PSYCHOMETRIC_LEAD", "SME_REVIEWER", "ITEM_REVIEWER"];
export const MODULE_EDITORS = ["PRODUCT_OWNER", "FRAMEWORK_OWNER", "PSYCHOMETRIC_LEAD"];
export const RPL_ROLES = ["RATER", "CHIEF_RATER", "MODERATOR", "SME_REVIEWER", "PRODUCT_OWNER"];
export const DOMAINS = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"].map((d) => ({ value: d, label: d }));
export const LEVELS = ["L1", "L2", "L3", "L4", "L5"].map((d) => ({ value: d, label: d }));

export type ModuleCard = { id: string; code: string; title_vi: string; title_en: string | null; domains: string[]; frameworks: string[]; levels: string[]; hours: number | null; lessons: number; practice: number; progress: number };
export type Path = { id: string; name_vi: string; name_en: string | null; description_vi: string | null; description_en: string | null; framework_code: string; level_code: string | null; modules: ModuleCard[]; enrolled: "SELF" | "COHORT" | null };
export type DomainScore = Record<string, { correct: number; total: number }>;
export type Home = { modules: ModuleCard[]; paths: Path[]; can_diagnose: boolean; diagnostic: { id: string; framework_code: string; correct: number; total: number; by_domain: DomainScore; finished_at: string; suggested: string[] } | null };
export type Lesson = { id: string; title_vi: string; title_en: string | null; body_vi: string | null; body_en: string | null; video_url: string | null; package_id: string | null; minutes: number | null; done: boolean };
export type ModuleView = ModuleCard & { outcomes: string[] | null; activities: string[] | null; sources: string | null; licence: string | null; lesson_list: Lesson[] };
export type QuizItem = { id: string; domain: string; stem_vi: string; stem_en: string | null; options: { key: string; vi: string; en?: string }[]; answer: string | null; key?: string; explain_vi?: string | null; explain_en?: string | null };
export type Quiz = { id: string; purpose: "DIAGNOSTIC" | "PRACTICE"; framework_code: string; module_id: string | null; finished: boolean; correct: number | null; total: number; by_domain: DomainScore | null; items: QuizItem[] };
export type Entry = { id: string; title: string; entry_type: string; description: string | null; evidence_ref: string | null; ai_declaration: string | null; verification_status: string; created_at: string; in_rpl: boolean; shares: { id: string; token: string; expires_at: string }[] };
export type RplCase = {
  id: string; code: string; framework_code: string; level_code: string; statement: string | null; status: string; outcome: string | null; decision_note: string | null; submitted_at: string | null; reviews_done: number; assessors: number;
  evidence: { entry_id: string; domain_code: string; claim: string | null; entry: { title: string; description: string | null; evidence_ref: string | null; ai_declaration: string | null } }[];
};
export type RplReview = { ratings: Record<string, string>; recommendation: string; comment: string };
export type RplAdmin = RplCase & { mine: (RplReview & { submitted: boolean }) | null; can_decide: boolean; reviews: RplReview[] | null };
export type Status = "DRAFT" | "PUBLISHED" | "RETIRED";

/** Vietnamese for Vietnamese readers, English for everyone else, whichever exists. */
export const pick = (locale: string, vi: string | null | undefined, en: string | null | undefined) => (locale === "vi" ? vi || en : en || vi) ?? "";
export const band = (s: { correct: number; total: number }) => (s.correct / Math.max(s.total, 1) >= 0.8 ? "High" : s.correct / Math.max(s.total, 1) >= 0.5 ? "Mid" : "Low");
