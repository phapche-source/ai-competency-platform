export type RuleKind = "SLOT" | "RETAKE" | "PROCTOR";
/** What each rule may set. The database keeps every version. */
export const RULE_FIELDS = {
  SLOT: { late_minutes: "num" },
  RETAKE: { wait_days: "num", max_per_year: "num" },
  PROCTOR: { no_face_s: "num", multi_face_s: "num", gaze_s: "num", voice_s: "num", snapshot_min: "num", review_warnings: "num", auto_message: "bool" },
} as const satisfies Record<RuleKind, Record<string, "num" | "bool">>;
export type RuleField = "late_minutes" | "wait_days" | "max_per_year" | "no_face_s" | "multi_face_s" | "gaze_s" | "voice_s" | "snapshot_min" | "review_warnings" | "auto_message";
export type Rule = {
  id: string; kind: RuleKind; version: number; value: Partial<Record<RuleField, number | boolean>>; note: string | null; status: "DRAFT" | "ACTIVE" | "RETIRED";
  created_at: string; created_by: string | null; approved_at: string | null; approved_by: string | null;
};
