export const SYSTEM_ROLES = ["PRODUCT_OWNER", "TECH_LEAD"];
export const REF_ROLES = ["PRODUCT_OWNER", "TECH_LEAD", "EXAM_OPS"];
export const CENTER_EDITORS = ["PRODUCT_OWNER", "EXAM_OPS"];
export const EMAIL_ROLES = ["PRODUCT_OWNER", "EXAM_OPS"];
export const CHECK_ROLES = ["PRODUCT_OWNER", "TECH_LEAD", "DPO"];
export const SYSTEM_VIEW = ["PRODUCT_OWNER", "TECH_LEAD", "EXAM_OPS", "DPO"];

export type ModuleStatus = "ON" | "MAINTENANCE" | "OFF";
export type AppModule = { key: string; name_vi: string; name_en: string; path: string; status: ModuleStatus; message_vi: string | null; message_en: string | null; back_at: string | null; updated_at: string; by: string | null };
export type Feature = { key: string; name_vi: string; name_en: string; is_on: boolean; updated_at: string; by: string | null };
export type RefList = { code: string; vi: string; en: string; items: { code: string; vi: string; en: string | null; sort: number; active: boolean }[] };
export type Center = { id: string; code: string; name: string; city: string; address: string; email: string | null; phone: string | null; manager: string | null; active: boolean; upcoming: number };
export type JobState = { job: string; last_start: string; last_end: string; last_ok: boolean; last_note: string | null; last_ok_at: string | null; fails: number };
export type JobRun = { id: number; job: string; started_at: string; ended_at: string; ok: boolean; note: string | null; by: string | null };
export type Check = { n: number; ok: boolean; found: string[] | null };
export type CheckRun = { id: string; at: string; by: string | null; passed: number; total: number; results: Check[] };
export const GAP_STATUS = ["SUPPORTED", "CONFIGURABLE", "NEEDS_EXTENSION", "BLOCKED"] as const;
export type Gap = { id: string; requirement_code: string; requirement_title: string; requirement_detail: string | null; v12_section: string | null; module_or_table: string | null; screen_path: string | null; status: (typeof GAP_STATUS)[number]; evidence_ref: string | null; notes: string | null; updated_at: string };
