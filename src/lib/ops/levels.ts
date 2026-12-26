import "server-only";
import { BadField, bool, json, many, num, oneOf, text, uuid, uuidOrNull } from "./fields";
import type { RpcAction } from "./run";
import { LEVELS } from "./shared";

export const RULE_VIEW = ["EXAM_BOARD", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "CHIEF_RATER"];
export const CRITICAL_VIEW = [...RULE_VIEW, "MODERATOR", "RATER", "SME_REVIEWER"];
export const FAMILIES = ["KNOW", "APPLY", "VERIFY", "JUDGE", "CREATE", "PORTFOLIO", "DEFEND"] as const;
export const COMPONENTS = ["CASE_SCENARIO", "PERFORMANCE_TASK", "ASSURANCE_CHALLENGE", "PORTFOLIO_CAPSTONE"] as const;
export const KINDS = ["LOWER_LEVEL", "ROUTING", "CROSS_FRAMEWORK"] as const;
export const GOLDEN_RULES = ["THEORY", "PRACTICAL_V1", "LEVEL_V12"] as const;
export const REVIEWERS = ["EXAM_BOARD", "CHIEF_RATER", "MODERATOR", "DPO"] as const;

const RULE = ["/quan-tri/luat-cap"], CRIT = ["/quan-tri/loi-nghiem-trong"], TRACE = ["/quan-tri/ket-luan/[id]"], REVIEW = ["/quan-tri/xet-bac"], STD = ["/quan-tri/chuan-bac", "/quan-tri/chuan-bac/[id]"];
const id = (f: FormData) => ({ p_id: uuid(f, "id") });

/** "D4:L3, D5:L3" as an object; anything else is refused. */
function pairs(raw: string, key: RegExp, value: RegExp): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of raw.split(/[,;\n]+/).map((x) => x.trim().toUpperCase()).filter(Boolean)) {
    const [k, v, more] = part.split(":").map((x) => x.trim());
    if (more !== undefined || !key.test(k) || !value.test(v ?? "")) throw new BadField(part);
    out[k] = v;
  }
  return out;
}
function perLevel<T>(f: FormData, prefix: string, read: (raw: string) => T): Record<string, T> {
  return Object.fromEntries(LEVELS.map((l) => [l, text(f, `${prefix}:${l}`, 500)] as const).filter(([, raw]) => raw).map(([l, raw]) => [l, read(raw)]));
}
const percent = (raw: string) => {
  const n = Number(raw.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new BadField(raw);
  return n;
};

export const levelActions = {
  ruleMode: { roles: ["EXAM_BOARD"], fn: "app_rule_mode_set", paths: RULE, args: (f) => ({ p_mode: oneOf(f, "mode", ["ADVISORY", "REQUIRED"]), p_min_questions: num(f, "min", 1, 50), p_reason: text(f, "reason", 1000) }) },
  rubricEvidence: { roles: ["EXAM_BOARD", "PSYCHOMETRIC_LEAD", "CHIEF_RATER"], fn: "app_rubric_evidence_set", paths: RULE, args: (f) => ({ p_rubric: uuid(f, "id"), p_families: many(f, "families", FAMILIES), p_components: many(f, "components", COMPONENTS) }) },
  goldenSave: { roles: ["EXAM_BOARD", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER"], fn: "app_golden_save", paths: RULE, args: (f) => ({ p_id: uuidOrNull(f, "id"), p_code: text(f, "code", 30), p_rule: oneOf(f, "rule", GOLDEN_RULES), p_title: text(f, "title", 300), p_input: json(f, "input", 5000), p_expected: json(f, "expected", 2000) }) },
  goldenDecide: { roles: ["EXAM_BOARD", "PSYCHOMETRIC_LEAD"], fn: "app_golden_decide", paths: RULE, args: (f) => ({ ...id(f), p_action: oneOf(f, "action", ["APPROVE", "RETIRE"]) }) },
  goldenRun: { roles: RULE_VIEW, fn: "app_golden_run_all", paths: RULE, args: () => ({}) },
  criticalSave: {
    roles: ["EXAM_BOARD", "PSYCHOMETRIC_LEAD", "CHIEF_RATER"], fn: "app_critical_save", paths: CRIT,
    args: (f) => ({ p_id: uuidOrNull(f, "id"), p_code: text(f, "code", 30), p_title: text(f, "title", 300), p_definition: text(f, "definition"), p_scope: text(f, "scope"), p_evidence: text(f, "evidence"), p_reviewer: oneOf(f, "reviewer", REVIEWERS), p_appeal: text(f, "appeal") }),
  },
  criticalDecide: { roles: ["EXAM_BOARD"], fn: "app_critical_decide", paths: CRIT, args: (f) => ({ ...id(f), p_action: oneOf(f, "action", ["APPROVE", "RETIRE"]) }) },
  finding: { roles: ["EXAM_BOARD", "CHIEF_RATER", "MODERATOR"], fn: "app_critical_find", paths: TRACE, args: (f) => ({ p_session_id: uuid(f, "session"), p_seq: text(f, "seq") ? num(f, "seq", 1, 50) : null, p_failure: uuid(f, "failure"), p_evidence: text(f, "evidence") }) },
  findingDecide: { roles: ["EXAM_BOARD", "CHIEF_RATER", "MODERATOR", "DPO"], fn: "app_critical_find_decide", paths: TRACE, args: (f) => ({ ...id(f), p_accept: bool(f, "accept") }) },
  levelPropose: {
    roles: ["EXAM_BOARD", "CHIEF_RATER", "PSYCHOMETRIC_LEAD"], fn: "app_level_review_propose", paths: REVIEW,
    args: (f) => ({ p_kind: oneOf(f, "kind", KINDS), p_session_id: uuid(f, "session"), p_to_level: text(f, "to") ? oneOf(f, "to", LEVELS) : null, p_mapping: uuidOrNull(f, "mapping"), p_reason: text(f, "reason"), p_evidence: text(f, "evidence", 8000) }),
  },
  levelDecide: { roles: RULE_VIEW, fn: "app_level_review_decide", paths: REVIEW, args: (f) => ({ ...id(f), p_accept: bool(f, "accept") }) },
  stdCreate: { roles: ["PSYCHOMETRIC_LEAD", "EXAM_BOARD"], fn: "app_std_create", paths: STD, args: (f) => ({ p_title: text(f, "title", 200), p_population: text(f, "population", 200), p_version: text(f, "version", 20), p_notes: text(f, "notes") }) },
  stdExpert: { roles: ["PSYCHOMETRIC_LEAD", "EXAM_BOARD"], fn: "app_std_expert", paths: STD, args: (f) => ({ ...id(f), p_expert: uuidOrNull(f, "expert"), p_name: text(f, "name", 120), p_email: text(f, "email", 200), p_role: text(f, "role", 200), p_organisation: text(f, "organisation", 200) }) },
  stdRound: { roles: ["PSYCHOMETRIC_LEAD", "EXAM_BOARD"], fn: "app_std_round", paths: STD, args: (f) => ({ ...id(f), p_action: oneOf(f, "action", ["OPEN", "CLOSE"]), p_note: text(f, "note") }) },
  stdJudge: {
    roles: null, fn: "app_std_judge", paths: STD,
    args: (f) => ({ ...id(f), p_marks: Object.fromEntries([...f.keys()].filter((k) => /^L[1-5]:\d+$/.test(k) && text(f, k)).map((k) => [k, percent(text(f, k))])) }),
  },
  stdPropose: {
    roles: ["PSYCHOMETRIC_LEAD", "EXAM_BOARD"], fn: "app_std_propose", paths: STD,
    args: (f) => ({ ...id(f), p_cuts: perLevel(f, "cut", percent), p_floors: perLevel(f, "floor", (x) => pairs(x, /^D[1-8]$/, /^L[1-5]$/)), p_weights: perLevel(f, "weight", (x) => pairs(x, new RegExp(`^(${FAMILIES.join("|")})$`), /^\d{1,3}$/)), p_rationale: text(f, "rationale") }),
  },
  stdSign: { roles: ["EXAM_BOARD"], fn: "app_std_sign", paths: STD, args: (f) => ({ ...id(f), p_accept: bool(f, "accept"), p_note: text(f, "note") }) },
} satisfies Record<string, RpcAction>;
