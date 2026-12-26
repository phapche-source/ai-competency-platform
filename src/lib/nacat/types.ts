/** Shapes returned by the public.nacato_* database functions (db/migrations/app_201). */
export type Two = { vi?: string; en?: string } | null;
export type Stage = "DRAFT" | "EVIDENCE" | "ASSESSING" | "REVIEW" | "COUNCIL" | "CONCLUDED" | "CANCELLED";
export type Result = "MET" | "PARTIAL" | "NOT_MET" | "INSUFFICIENT" | "NOT_APPLICABLE";
export type Outcome = "ACHIEVED" | "CONDITIONAL" | "NOT_ACHIEVED" | "INSUFFICIENT" | "SUSPENDED";
export type TeamRole = "LEAD" | "ASSESSOR" | "REVIEWER" | "COUNCIL";
export type OrgRole = "OWNER" | "CONTRIBUTOR" | "VIEWER";
export type Group = "E1" | "E2" | "E3" | "E4" | "E5";

export type Portal = {
  activated: boolean; version: { code: string; title_vi: string; title_en: string; status: string } | null;
  conditions: { code: string; title_vi: string; title_en: string; met: boolean; note: string | null }[];
  domains: { code: string; name: Two; observe_vi: string; observe_en: string; indicators: { code: string; title_vi: string; title_en: string }[] }[];
};
export type Me = {
  email: string; manager: boolean; staff: string[];
  orgs: { id: string; code: string; name: string; type: string; status: string; note: string | null; role: OrgRole | null }[];
  rounds: { id: string; code: string; org: string; status: Stage; is_pilot: boolean; team_role: TeamRole | null; org_role: OrgRole | null; period_from: string; period_to: string; evidence_due: string | null; outcome: Outcome | null }[];
};
export type Unit = { id: string; name: string; in_scope: boolean; note: string | null };
export type UseCase = {
  id: string; code: string; name: string; objective: string; unit_id: string | null; process_owner: string; vendor: string | null; model_version: string | null; data_source: string | null;
  data_class: string; risk_class: string; category: string; approval_point: string | null; fallback_plan: string | null; is_critical: boolean; in_scope: boolean; scope_reason: string | null;
};
export type OrgFile = {
  org: { id: string; code: string; legal_name: string; legal_code: string; org_type: string; parent_name: string | null; province: string | null; address: string | null; scope_statement: string; status: string; status_note: string | null; partner: string | null };
  my_role: OrgRole | null; manager: boolean; units: Unit[]; use_cases: UseCase[]; members: { email: string; full_name: string; job_title: string | null; role: OrgRole }[];
};
export type Workforce = { linked: boolean; threshold: number; frameworks: { framework: string; total: number | null; cells: { level: number | null; n: number | null }[] }[] };
export type Rules = Record<string, number>;
export type Library = {
  manager: boolean; council: boolean; versions: { id: string; code: string; status: string; title_vi: string; title_en: string }[];
  version: { id: string; code: string; title_vi: string; title_en: string; status: string; rules: Rules; source_note: string | null; approval_note: string | null } | null;
  domains: { code: string; name: Two; evidence_rule: Group[][]; requires_log: boolean }[];
  indicators: { id: string; code: string; domain_code: string; title_vi: string; title_en: string; is_critical: boolean; origin: string; critical_origin: string }[];
  questions: Question[]; rubric: Rubric[]; downgrades: Downgrade[];
  activation: { code: string; title_vi: string; title_en: string; met: boolean; note: string | null }[];
};
export type Question = { id: string; indicator_id: string; kind: string; text_vi: string; text_en: string | null };
export type Rubric = { score: number; desc_vi: string; desc_en: string };
export type Downgrade = { code: string; desc_vi: string; desc_en: string; max_score: number; is_active: boolean };
export type Staff = { email: string; full_name: string; affiliation: string | null; roles: string[]; is_active: boolean; has_account: boolean };

export type DomainScore = {
  code: string; total: number; na: number; met: number; partial: number; not_met: number; concluded: number; applicable: number;
  score: number | null; coverage: number | null; groups: Group[]; missing: (Group[] | "LOG")[]; status: "PASS" | "FAIL" | "INSUFFICIENT";
};
export type Compute = {
  algorithm: string; version: string; outcome: Outcome; roles: number; domains: DomainScore[];
  agreement: { pairs: number; agree: number | null; kappa: number | null }; gates: Record<"G1" | "G2" | "G3" | "G4" | "G5", string[]>;
};
export type Evidence = {
  id: string; code: string; title: string; grp: Group; is_log: boolean; owner_name: string; version_label: string; provenance: string; observed_from: string | null; observed_to: string | null;
  storage_kind: "FILE" | "POINTER"; file_name: string | null; sha256: string | null; pointer: string | null; classification: string; usage_limits: string; is_redacted: boolean; redaction_note: string | null;
  security_status: string; security_note: string | null; status: string; review_note: string | null; created_at: string; indicator_ids: string[]; can_open: boolean; from_parent: boolean;
};
export type Answer = { id: string; question_id: string; answer: string; stance: string; raw_score: number; downgrades: string[]; final_score: number; evidence_ids: string[] };
export type Interview = { id: string; role_code: string; person_label: string; domains: string[]; scheduled_at: string | null; place: string | null; status: string; interviewer?: string; summary?: string | null; answers?: Answer[] };
export type Rating = { indicator_id: string; email: string; result: Result; attrs: string[]; reason: string };
export type Final = { indicator_id: string; result: Result; basis: "AGREED" | "MODERATED" | "CARRIED"; reason: string | null };
export type Impact = {
  id: string; use_case_id: string; metric: string; definition: string; unit: string; lower_is_better: boolean; adopted_on: string | null; usage_rate: number | null; sample_size: number;
  ai_before: number; ai_after: number; cmp_before: number | null; cmp_after: number | null; source: string; confounders: string | null; side_effects: string | null; confidence: string;
};
export type Action = { id: string; indicator_id: string | null; gap: string; action: string; owner_name: string; due_date: string; status: string; close_note: string | null; close_evidence_id: string | null; return_note: string | null; overdue: boolean };
export type Feedback = { id: string; kind: "FEEDBACK" | "APPEAL"; indicator_ids: string[]; content: string; created_at: string; due_date: string | null; status: string; answer: string | null; handler?: string | null };
export type RoundFile = {
  me: { email: string; team_role: TeamRole | null; org_role: OrgRole | null; manager: boolean; inside: boolean; declared: boolean; handler: boolean };
  round: { id: string; code: string; org_id: string; status: Stage; domains: string[]; period_from: string; period_to: string; evidence_due: string | null; onsite_from: string | null; onsite_to: string | null; is_pilot: boolean; scope_locked_at: string | null; review_note?: string | null };
  org: { id: string; name: string; code: string; type: string }; version: { id: string; code: string; status: string; rules: Rules };
  parent: string | null; child: { id: string; code: string } | null; scope: { units: Unit[]; use_cases: UseCase[] };
  domains: { code: string; name: Two; evidence_rule: Group[][]; requires_log: boolean }[];
  indicators: { id: string; code: string; domain: string; title_vi: string; title_en: string; is_critical: boolean }[];
  team: { email: string | null; name: string; affiliation: string | null; role: TeamRole; declared: boolean }[];
  requests: { id: string; domain_code: string; description: string; groups: Group[]; due_date: string | null; status: string }[];
  evidence: Evidence[];
  samples: { id: string; use_case_id: string; method?: string; reason?: string | null; pool_size?: number; revealed_at: string | null; result?: string | null; result_note?: string | null }[];
  interviews: Interview[];
  observations: { id: string; kind: string; use_case_id: string | null; indicator_ids: string[]; scenario: string; expected: string; actual: string; result: string; detected: boolean; remediated: boolean; confirmed: boolean; occurred_on: string }[];
  findings: { id: string; kind: string; description: string; is_controlled: boolean; control_note: string | null; recorded_by?: string }[];
  conflicts: { indicator_id: string; kinds: string[]; detail: { role: string; score: number }[]; note: string | null; resolved: boolean }[];
  ratings: Rating[]; rated: Record<string, number>; raters: number; finals: Final[]; compute: Compute | null;
  decision: { computed: Outcome; outcome: Outcome; rationale: string; signer1?: string; signer1_name: string | null; signed1_at: string; signer2_name?: string | null; signed2_at: string | null; verify_code: string | null } | null;
  actions: Action[]; impacts: Impact[]; feedback: Feedback[]; questions: Question[]; rubric: Rubric[]; downgrades: Downgrade[];
  staff: { email: string; name: string; roles: string[] }[]; events: { at: string; actor: string | null; action: string; detail: string | null }[];
};

export const GROUPS: Group[] = ["E1", "E2", "E3", "E4", "E5"];
export const DOMAINS = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"];
export const RESULTS: Result[] = ["MET", "PARTIAL", "NOT_MET", "INSUFFICIENT", "NOT_APPLICABLE"];
export const ATTRS = ["STANDARD", "OWNER", "SCOPE", "EXECUTION", "CHECK"];
export const FILE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain", "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.presentationml.presentation"];
export const MAX_FILE = 20 * 1024 * 1024;

/** The functions a page may call through runNacat(); each one checks the caller's rights in the database. */
export const CALLS = ["org_register", "org_update", "org_decide", "unit_save", "use_case_save", "member_save", "library_save", "version_clone", "version_status", "activation_save", "staff_save",
  "round_create", "round_plan", "team_save", "no_conflict", "round_move", "request_save", "request_pack", "evidence_security", "evidence_review", "sample_pick", "sample_reveal", "sample_result",
  "interview_save", "answer_save", "observation_save", "finding_save", "contradiction_resolve", "rate", "moderate", "sign", "impact_save", "action_save", "action_submit", "action_close", "reassess", "feedback_add", "feedback_answer"] as const;
export type Call = (typeof CALLS)[number];
