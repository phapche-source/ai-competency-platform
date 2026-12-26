export const API_VIEW = ["PRODUCT_OWNER", "TECH_LEAD", "EXAM_OPS", "DPO"];
export const API_ADMIN = ["PRODUCT_OWNER", "TECH_LEAD"];
export const LEARNER_ROLES = ["PRODUCT_OWNER", "TECH_LEAD", "EXAM_OPS"];

export const SCOPES = ["candidates.read", "results.read", "learners.read", "learners.write"] as const;
export const EVENTS = ["booking.paid", "candidate.checked_in", "result.decided", "credential.issued", "credential.revoked", "credential.suspended"] as const;
export const DATASETS = ["candidates", "results", "learners", "organisations"] as const;

export type Org = { id: string; code?: string; name: string; learners?: number };
export type ApiKey = { id: string; org: string | null; prefix: string; label: string | null; scopes: string[]; rate: number; active: boolean; created_at: string; expires_at: string | null; last_used_at: string | null; revoked_at: string | null; calls_24h: number };
export type ApiCall = { id: string; org: string | null; prefix: string | null; method: string; endpoint: string; status: number; items: number | null; at: string };
export type Hook = { id: string; org_id: string | null; org: string | null; url: string; events: string[]; active: boolean; note: string | null; last_ok_at: string | null; fails: number };
export type OutItem = { id: string; kind: "WEBHOOK" | "XAPI"; type: string; payload: unknown; status: "PENDING" | "SENDING" | "SENT" | "FAILED"; attempts: number; next_at: string; last_status: number | null; last_error: string | null; created_at: string; sent_at: string | null; url: string | null };
export type LearnerRow = { external_id: string; full_name: string; email: string | null; phone: string | null; date_of_birth: string | null; grade: string | null; class_name: string | null; guardian_name: string | null; guardian_phone: string | null; status: "ACTIVE" | "INACTIVE"; updated_at: string };
export type SyncRun = { id: string; at: string; source: string; added: number; changed: number; unchanged: number; deactivated: number; errors: number; by: string | null };
export type SyncResult = { added: number; changed: number; unchanged: number; deactivated: number; errors: { row: number; external_id: string; error: string }[]; dry_run: boolean };
