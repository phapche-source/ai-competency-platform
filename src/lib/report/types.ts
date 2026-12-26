export type Key = { key: string; n: number };
export type Funnel = Record<"registered" | "cancelled" | "paid" | "attended" | "theory" | "practical" | "decided" | "certified", number>;
export type Scores = { people: number; hidden: boolean; average: number | null; domains: { domain: string; percent: number | null }[] | null; levels: { level: string; n: number }[] | null };
export type Overview = {
  funnel: Funnel; money: { billed: number; verified: number }; days_to_result: number | null; months: { month: string; registered: number; verified: number }[] | null;
  frameworks: Key[]; regions: Key[]; channels: { school: number; individual: number }; scores: Scores; trial_left_out: number; orgs: { id: string; name: string }[];
};
export type SchoolReport = {
  org: { id: string; code: string; name: string }; branding: { display_name: string | null; primary_color: string | null; footer_text: string | null; logo_mime: string | null; logo_base64: string | null } | null;
  funnel: Funnel; scores: Scores; by_framework: { framework: string; scores: Scores }[];
  batches: { code: string; framework: string | null; exam_date: string | null; registered: number; paid: number; attended: number }[];
  classes: { name: string; framework: string | null; members: number; enrolled: number; progress: number | null }[];
};
export type RaterReport = {
  overall: { pairs: number; exact: number | null; within1: number | null; qwk: number | null }; waiting: number; gaps_open: number;
  raters: { code: string; active: boolean; done: number; waiting: number; hours: number | null; returned: number; pairs: number; exact: number | null; within1: number | null; severity: number | null }[];
};
export type IntegrityReport = {
  sessions: number; voided: number; events: (Key & { severity: string; sessions: number })[]; photos: { n: number; flagged: number; overdue: number }; incidents: (Key & { open: number })[];
  top_sessions: { id: string; code: string; n: number }[]; items: { used: number; max: number | null; over: number }; exports: number; lookups: { n: number; missed: number }; actions: Key[];
};
export type Balance = {
  groups: { dim: string; key: string; registered: number; attended: number; sat: number; score: number | null; certified_rate: number | null }[];
  costs: { id: string; month: string; category: string; amount: number; note: string | null }[]; cost_total: number; sat: number; verified_people: number; can_cost: boolean;
};
export type Lineage = { kind: "CREDENTIAL" | "ITEM" | "NONE"; steps: { key: string; at: string | null; facts: Record<string, string | number | boolean | null> | null }[] };
export type Alert = { code: string; threshold: number; severity: "CRITICAL" | "WARNING" | "INFO"; enabled: boolean; n: number; samples: string[]; snoozed_until: string | null; snooze_note: string | null };
export type ResearchExport = {
  id: string; title: string; purpose: string; framework_code: string | null; date_from: string | null; date_to: string | null; status: "REQUESTED" | "APPROVED" | "REJECTED";
  requested_by: string | null; requested_at: string; decided_by: string | null; decision_note: string | null; expires_at: string | null; downloads: number; can_decide: boolean; can_download: boolean;
};

export const COST_KINDS = ["VENUE", "PROCTORING", "RATING", "CONTENT", "PLATFORM", "SUPPORT", "OTHER"] as const;
export const FUNNEL_KEYS = ["registered", "paid", "attended", "theory", "practical", "decided", "certified"] as const;

/** Each report and who may open it; the database checks the same roles again. */
export const REPORTS = [
  { href: "/quan-tri/bao-cao", label: "rpt.tOverview", roles: ["PRODUCT_OWNER", "EXECUTIVE", "EXAM_BOARD", "FINANCE"] },
  { href: "/quan-tri/bao-cao/don-vi", label: "rpt.tSchool", roles: ["PRODUCT_OWNER", "EXECUTIVE", "EXAM_BOARD", "EXAM_OPS"] },
  { href: "/quan-tri/bao-cao/giam-khao", label: "rpt.tRaters", roles: ["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "EXAM_BOARD", "MODERATOR"] },
  { href: "/quan-tri/bao-cao/an-ninh", label: "rpt.tIntegrity", roles: ["PRODUCT_OWNER", "EXAM_BOARD", "SECURITY_REVIEWER", "DPO", "EXAM_OPS", "TECH_LEAD"] },
  { href: "/quan-tri/bao-cao/can-bang", label: "rpt.tBalance", roles: ["PRODUCT_OWNER", "EXECUTIVE", "EXAM_BOARD", "FAIRNESS_REVIEWER", "ACCESSIBILITY_REVIEWER", "FINANCE"] },
  { href: "/quan-tri/bao-cao/nguon-goc", label: "rpt.tLineage", roles: ["PRODUCT_OWNER", "EXAM_BOARD", "PSYCHOMETRIC_LEAD", "FRAMEWORK_OWNER", "CHIEF_RATER"] },
  { href: "/quan-tri/bao-cao/nghien-cuu", label: "rpt.tResearch", roles: ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "EXAM_BOARD", "DPO"] },
  { href: "/quan-tri/bao-cao/canh-bao", label: "rpt.tAlerts", roles: ["PRODUCT_OWNER", "TECH_LEAD", "EXAM_OPS", "EXAM_BOARD", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "SECURITY_REVIEWER", "DPO", "EXECUTIVE"] },
] as const;
export type ReportHref = (typeof REPORTS)[number]["href"];
export const REPORT_ROLES: string[] = [...new Set(REPORTS.flatMap((r) => r.roles as readonly string[]))];
