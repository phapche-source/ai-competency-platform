import type { AiMode, Branch, Kind, Level, Result, RoomAnswer, RoomFile, Scoring, Text, Topic } from "@/lib/nls/types";

/** The database checks the same roles again in every function. */
export const CONFIG_ROLES = ["PRODUCT_OWNER", "FRAMEWORK_OWNER"];
export const VNEID_ROLES = ["PRODUCT_OWNER", "TECH_LEAD"];
export const HOME_ROLES = ["PRODUCT_OWNER", "TECH_LEAD", "FRAMEWORK_OWNER", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "SME_REVIEWER", "EXAM_OPS", "EXAM_BOARD", "CHIEF_RATER", "EXECUTIVE"];
export const BANK_VIEW = ["PRODUCT_OWNER", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "SME_REVIEWER", "EXAM_BOARD"];
export const BANK_AUTHOR = ["ITEM_AUTHOR", "PRODUCT_OWNER", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD"];
export const BANK_APPROVE = ["SME_REVIEWER", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER"];
export const BLUEPRINT_EDIT = ["BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER"];
export const EVENT_VIEW = ["EXAM_OPS", "PRODUCT_OWNER", "TECH_LEAD", "EXAM_BOARD"];
export const EVENT_EDIT = ["EXAM_OPS", "PRODUCT_OWNER"];
export const RATE = ["RATER", "CHIEF_RATER"];
export const RESULT_VIEW = ["EXAM_BOARD", "PRODUCT_OWNER", "EXAM_OPS", "PSYCHOMETRIC_LEAD"];
export const REPORT_VIEW = ["PRODUCT_OWNER", "EXECUTIVE", "EXAM_OPS", "EXAM_BOARD", "PSYCHOMETRIC_LEAD"];
export const ANY_ROLE = [...new Set([...HOME_ROLES, ...RATE])];

export type AdminProgram = {
  code: string; name: Text; engine: "VTHRIVE" | "DCA"; prefix: string; status: "DRAFT" | "OPEN" | "CLOSED"; scoring: Scoring; vneid_mode: string; snapshot_seconds: number;
  framework: { code: string; name: string; reference: string; topics: number; short: number; descriptors: number; mappings: number; mappings_open: number } | null;
  levels: Level[] | null; branches: Branch[] | null; topics: Topic[] | null; targets: { items: number; tasks: number };
  bank: { items: number; items_active: number; by_topic: { topic: string; level: string; status: string; n: number }[] };
  task_bank: { tasks: number; tasks_active: number; portfolio: number };
};
export type BankStatus = "DRAFT" | "REVIEW" | "ACTIVE" | "REJECTED" | "RETIRED";
export const BANK_STATUSES: BankStatus[] = ["DRAFT", "REVIEW", "ACTIVE", "REJECTED", "RETIRED"];
export type Item = {
  id: string; code: string; topic_code: string; level_code: string; branch_code: string | null; difficulty: string; item_type: string; stem: Text; options: { key: string; text: Text }[];
  answer_key: string[] | Record<string, boolean>; rationale: string; source: string; status: BankStatus; review_note: string | null; mine: boolean;
};
export type Criterion = { id?: string; title: string; max: number; guide: string | null };
export type Task = {
  id: string; code: string; title: string; scenario: string; outputs: string; topic_codes: string[]; level_code: string; branch_code: string | null; ai_mode: AiMode; is_portfolio: boolean;
  rubric: Criterion[]; status: BankStatus; review_note: string | null; mine: boolean;
};
export type Cell = { topic: string; level: string; difficulty: string; type: string; n: number };
export type BlueprintTask = { level: string; ai_mode: AiMode | null; n: number };
export type Blueprint = {
  id: string; code: string; title: string; kind: Kind; branch_code: string | null; minutes: number; practical_minutes: number; cells: Cell[]; tasks: BlueprintTask[]; status: "DRAFT" | "ACTIVE" | "RETIRED"; mine: boolean;
  check: { items: number; short: (Cell & { need: number; have: number })[]; tasks_short: (BlueprintTask & { need: number; have: number })[]; gates_missing: string[] };
};
export type ExamEvent = { id: string; program: string; code: string; kind: Kind; name: string; org_name: string | null; province: string | null; starts_at: string; ends_at: string; status: "OPEN" | "CLOSED"; roster: number; started: number; done: number };
export type ApiKey = { id: string; org: string; last4: string; active: boolean; last_used_at: string | null };
export type QueueRow = { task: string; session: string; program: string; kind: Kind; title: string; level: string; marks: number; mine: boolean; third: boolean; at: string };
export type Paper = {
  task: string; session: string; state: string; frozen: { title: string; scenario: string; outputs: string; level: string; ai_mode: AiMode; rubric: (Criterion & { id: string })[] };
  answer: Partial<RoomAnswer> | null; files: RoomFile[] | null; ai: { prompt: string; reply: string | null; model: string | null; at: string }[]; mine: { scores: Record<string, number>; note: string | null; percent: number } | null;
};
export type ResultRow = {
  id: string; code: string; program: string; kind: Kind; state: string; branch: string; at: string; name: string | null; event: string | null; result: Result | null; warnings: number; photos: number; photos_flagged: number;
  signed: number; signed_me: boolean; credential: { code: string; status: string } | null;
};
export type Report = {
  hidden: number; total: number | null; orgs: string[];
  rows: { group: string; n: number; theory: number | null; practical: number | null; levels: Record<string, number>; domains: Record<string, number> | null }[];
};
export type ImportCheck = { total: number; bad: number; errors: { row: number; error: string }[]; saved: boolean | number };
