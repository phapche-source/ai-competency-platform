import "server-only";
import { UUID } from "@/lib/rpc-error";
import { bool, dateOrNull, many, num, numOrNull, oneOf, text, textOrNull, uuid, BadField } from "./fields";
import type { RpcAction } from "./run";
import { CONFLICT_TYPES, LEVELS } from "./shared";
import { POPULATIONS } from "@/app/quan-tri/nhiem-vu/shared";

const FILES = ["/quan-tri/phan-cong/ho-so"], RUBRIC = ["/quan-tri/rubric", "/quan-tri/rubric/[id]"], ME = ["/quan-tri/cham-thi/hieu-chuan"];
export const RATERS = ["RATER", "CHIEF_RATER", "MODERATOR"];
const id = (f: FormData) => uuid(f, "id");

/** One select per criterion, named lv:<criterion code>. */
export function levels(f: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (k.startsWith("lv:") && typeof v === "string") {
    if (!/^[\w.-]{1,40}$/.test(k.slice(3)) || !/^[\w.-]{1,20}$/.test(v)) throw new BadField(k);
    out[k.slice(3)] = v;
  }
  return out;
}
const uuids = (f: FormData, k: string) => f.getAll(k).map(String).filter((v) => UUID.test(v));

export const markingActions = {
  fileSave: { roles: ["PRODUCT_OWNER", "CHIEF_RATER"], fn: "app_rater_file_save", paths: FILES, args: (f) => ({ p_rater_id: id(f), p_specialty: text(f, "specialty", 500), p_populations: many(f, "populations", POPULATIONS), p_levels: many(f, "levels", LEVELS), p_until: dateOrNull(f, "until"), p_note: text(f, "note", 2000) }) },
  trainingAdd: { roles: ["PRODUCT_OWNER", "CHIEF_RATER", "EXAM_OPS"], fn: "app_rater_training_add", paths: FILES, args: (f) => ({ p_rater_id: id(f), p_title: text(f, "title", 300), p_provider: text(f, "provider", 300), p_on: dateOrNull(f, "on"), p_hours: numOrNull(f, "hours", 0, 1000), p_result: text(f, "result", 300) }) },
  calibRequire: { roles: ["PRODUCT_OWNER", "EXAM_BOARD"], fn: "app_calibration_require", paths: FILES, args: (f) => ({ p_on: bool(f, "on") }) },
  aiSwitch: { roles: ["PRODUCT_OWNER"], fn: "app_ai_marking_switch", paths: FILES, args: (f) => ({ p_on: bool(f, "on") }) },
  calibOpen: { roles: ["CHIEF_RATER", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD"], fn: "app_calibration_open", paths: FILES, args: (f) => ({ p_title: text(f, "title", 200), p_sample_ids: uuids(f, "samples"), p_max_deviation: num(f, "dev", 0, 3), p_max_failed: num(f, "failed", 0, 19), p_valid_months: num(f, "months", 1, 36) }) },
  calibClose: { roles: ["CHIEF_RATER", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD"], fn: "app_calibration_close", paths: FILES, args: (f) => ({ p_round_id: id(f) }) },
  calibMark: { roles: RATERS, fn: "app_calibration_mark", paths: ME, args: (f) => ({ p_sample_id: id(f), p_levels: levels(f) }) },
  conflict: { roles: RATERS, fn: "app_conflict_declare", paths: ME, args: (f) => ({ p_type: oneOf(f, "type", CONFLICT_TYPES), p_party: text(f, "party", 300), p_org_code: textOrNull(f, "org", 100), p_note: text(f, "note", 2000) }) },
  recuse: { roles: RATERS, fn: "app_rater_recuse", paths: ["/quan-tri/cham-thi"], ok: "mr.recused", args: (f) => ({ p_assignment_id: id(f), p_type: oneOf(f, "type", CONFLICT_TYPES), p_note: text(f, "note", 2000) }) },
  noConflict: { roles: RATERS, fn: "app_rater_no_conflict", paths: ["/quan-tri/cham-thi/[assignmentId]"], args: (f) => ({ p_assignment_id: id(f) }) },
  rubricText: { roles: ["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR"], fn: "app_rubric_text_save", paths: RUBRIC, args: (f) => ({ p_kind: oneOf(f, "kind", ["LEVEL", "CRITERION"]), p_id: id(f), p_text: text(f, "text") }) },
  rubricErrors: { roles: ["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "SME_REVIEWER"], fn: "app_rubric_errors_save", paths: RUBRIC, args: (f) => ({ p_rubric_id: id(f), p_text: text(f, "text", 8000) }) },
  sampleSave: { roles: ["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "SME_REVIEWER"], fn: "app_marking_sample_save", paths: RUBRIC, args: (f) => ({ p_rubric_id: id(f), p_title: text(f, "title", 200), p_body: text(f, "body", 60000), p_levels: levels(f), p_commentary: text(f, "commentary", 8000) }) },
  sampleReview: { roles: ["CHIEF_RATER", "EXAM_BOARD", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER"], fn: "app_marking_sample_review", paths: RUBRIC, args: (f) => ({ p_id: id(f), p_status: oneOf(f, "status", ["APPROVED", "RETIRED"]) }) },
} satisfies Record<string, RpcAction>;
