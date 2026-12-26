import type { WatchRow } from "../giam-sat/shared";

export type CaseRow = { id: string; type: string; severity: string; status: "open" | "reviewing" | "upheld" | "dismissed"; opened_at: string; opened_by: string | null; notified: boolean; proposed: boolean; code: string; session_id: string; name: string | null };
export type CaseDetail = {
  id: string; type: string; severity: string; status: CaseRow["status"]; opened_at: string; opened_by: string | null; notified_at: string | null; appeal_deadline: string | null; decision: string | null; rule: string | null;
  decided_at: string | null; signers: string[]; proposal: { status: "upheld" | "dismissed"; decision: string; rule: string; by: string | null; mine: boolean; at: string } | null; can_sign: boolean; session: WatchRow; rule_version: string | null;
  evidence: { type: string; text: string; by: string | null; at: string }[]; log: { kind: string; body: string | null; by: string | null; at: string }[];
};
