import "server-only";
import { bool, dateOrNull, many, num, numOrNull, oneOf, text, textOrNull, uuid, uuidOrNull } from "./fields";
import { levels } from "./marking";
import type { RpcAction } from "./run";

const HOME = ["/truong-hoc", "/truong-hoc/hoc-sinh", "/truong-hoc/an-toan"], TASK = ["/truong-hoc/nhiem-vu/[id]"], PUPIL = ["/truong-hoc/hoc-sinh/[id]"], STAFF = ["/quan-tri/an-toan", "/truong-hoc/an-toan"];
const DOMAINS = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"];
const id = (f: FormData) => uuid(f, "id");

/** roles: null = the database checks that the person belongs to the school. */
export const schoolActions = {
  safetySave: { roles: null, fn: "app_school_safety_save", paths: HOME, args: (f) => ({ p_name: text(f, "name", 200), p_phone: text(f, "phone", 30), p_email: text(f, "email", 200), p_procedure: text(f, "procedure", 20000) }) },
  pupilSave: { roles: null, fn: "app_school_pupil_save", paths: [...HOME, ...PUPIL], args: (f) => ({ p_id: uuidOrNull(f, "id"), p_code: text(f, "code", 40), p_name: text(f, "name", 200), p_dob: dateOrNull(f, "dob"), p_grade: num(f, "grade", 1, 12), p_class: text(f, "class", 40), p_consent: bool(f, "consent"), p_age_note: text(f, "ageNote", 1000), p_active: !bool(f, "inactive") }) },
  taskCreate: { roles: null, fn: "app_school_task_create", paths: HOME, args: (f) => ({ p_title: text(f, "title", 200), p_instructions: text(f, "text", 20000), p_domains: many(f, "domains", DOMAINS), p_grade_from: num(f, "from", 1, 12), p_grade_to: num(f, "to", 1, 12), p_group: bool(f, "group"), p_ai_rule: text(f, "ai", 2000), p_supervision: oneOf(f, "sup", ["LED", "SUPERVISED", "INDEPENDENT"]), p_due: dateOrNull(f, "due"), p_class: text(f, "class", 40) }) },
  taskClose: { roles: null, fn: "app_school_task_close", paths: [...HOME, ...TASK], args: (f) => ({ p_id: id(f) }) },
  workRecord: { roles: null, fn: "app_school_work_record", paths: TASK, args: (f) => ({ p_id: id(f), p_group_name: text(f, "groupName", 200), p_group_product: text(f, "groupProduct", 20000), p_pupil_part: text(f, "own", 20000), p_adult_part: text(f, "adult", 20000), p_adult_who: text(f, "adultWho", 200), p_support: numOrNull(f, "support", 0, 3) }) },
  workMark: { roles: null, fn: "app_school_work_mark", paths: TASK, args: (f) => ({ p_id: id(f), p_marks: levels(f), p_note: text(f, "note", 8000) }) },
  workSettle: { roles: null, fn: "app_school_work_settle", paths: TASK, args: (f) => ({ p_id: id(f), p_marks: levels(f), p_note: text(f, "note", 8000) }) },
  reportPrepare: { roles: null, fn: "app_school_report_prepare", paths: PUPIL, args: (f) => ({ p_pupil: id(f), p_message: text(f, "message", 5000) }) },
  reportDecide: { roles: null, fn: "app_school_report_decide", paths: PUPIL, args: (f) => ({ p_id: id(f), p_accept: bool(f, "accept") }) },
  safetyReport: { roles: null, fn: "app_safety_report", paths: STAFF, args: (f) => ({ p_exam_code: textOrNull(f, "exam", 60), p_pupil: uuidOrNull(f, "pupil"), p_kind: oneOf(f, "kind", ["DISTRESS", "HEALTH", "CONTACT", "CONTENT", "PRIVACY", "OTHER"]), p_urgent: bool(f, "urgent"), p_description: text(f, "text", 8000) }) },
  safetyAct: { roles: ["EXAM_OPS", "EXAM_BOARD", "DPO", "PRODUCT_OWNER"], fn: "app_safety_act", paths: STAFF, args: (f) => ({ p_id: id(f), p_action: oneOf(f, "action", ["PAUSE", "RESUME", "REFER", "NOTE", "CLOSE"]), p_note: text(f, "note", 4000) }) },
} satisfies Record<string, RpcAction>;

export type Bi = { vi: string; en: string };
export type School = {
  org: string; admin: boolean; ready: boolean;
  safety: { contact_name: string; contact_phone: string; contact_email: string | null; procedure: string; reviewed_at: string } | null;
  official_contact: { name: string | null; phone: string | null; email: string | null } | null;
  domains: { code: string; name: Bi }[];
  pupils: { id: string; code: string; name: string; grade: number; class: string | null; stage: string; age_note: string | null; consent: boolean; active: boolean }[];
  tasks: { id: string; title: string; domains: string[]; grade_from: number; grade_to: number; due_on: string | null; status: "OPEN" | "CLOSED"; teacher: string; total: number; final: number }[];
  cases: SafetyCase[];
};
export type SafetyCase = {
  id: string; code: string; org: string | null; contact: { name: string; phone: string } | null; pupil: string | null; exam: string | null; kind: "DISTRESS" | "HEALTH" | "CONTACT" | "CONTENT" | "PRIVACY" | "OTHER"; urgent: boolean; description: string;
  status: "OPEN" | "REFERRED" | "CLOSED"; paused: string | null; at: string; by: string; log: { action: "REPORTED" | "PAUSE" | "RESUME" | "REFER" | "NOTE" | "CLOSE"; note: string; at: string; by: string }[];
};
export type Profile = { domain: string; name: Bi; pieces: number; counted: number; level: string | null; enough: boolean }[];
