export type Appeal = {
  id: string; type: "RESULT" | "INTEGRITY"; code: string | null; part: string | null; level: string | null; session_id: string; candidate: string | null; reason: string;
  submitted_at: string; status: string; received_at: string | null; hash: string | null; reviewer: string | null; reviewer_name: string | null;
  opinion: string | null; recommendation: string | null; proposed_outcome: string | null; proposed_notes: string | null; proposed_by: string | null; proposed_name: string | null;
  outcome: string | null; notes: string | null; decided_at: string | null; change: { kind: string; before?: number; after?: number } | null;
};
export type AppealDetail = {
  snapshot: {
    decision: { total_score: number; max_total: number; awarded_level: number | null; outcome: string } | null;
    responses: unknown[]; submissions: { seq: number; text: string | null; files: string[] | null }[];
    ratings: { pass: number; status: string; critical: boolean; completed_at: string | null; summary: { percent: number | null } | null }[];
  } | null;
  hash_ok: boolean; rescore: { raw: number; total: number } | null;
  events: { at: string; type: string; by: string | null; reason: string | null }[];
  reviewers: { user_id: string; name: string }[];
};
