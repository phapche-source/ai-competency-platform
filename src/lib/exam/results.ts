import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import { classify, ExamError } from "./theory";

/** Shape returned by DB _app_practical_final (app_10b); candidate copies carry no rater identities. */
export type PassInfo = { pass_number?: number; status?: string | null; rater_code?: string | null; percent?: number | null } | null;
export type FinalTask = {
  seq: number; component_type?: string | null; task_code?: string | null; marks?: number | null; status?: string | null;
  rubric_percent?: number | null; points?: number | null; state?: string | null; critical_failure?: boolean | null; passes?: PassInfo[] | null;
};
export type PracticalFinal = {
  state?: "FINAL" | "AWAITING_RATERS" | "AWAITING_THIRD_RATER" | string | null;
  percent?: number | null; points?: number | null; total_marks?: number | null; pass_threshold_pct?: number | null;
  critical_failure?: boolean | null; marks_status?: string | null; missing_task_slots?: number | null; proposed_level?: string | null;
  part1?: { points?: number | null; marks?: number | null; mcq_correct?: number | null; mcq_total?: number | null; fr_points?: number | null; fr_max?: number | null; fr_state?: string | null } | null;
  tasks?: FinalTask[] | null;
};
export type Credential = { status?: string | null; credential_code?: string | null } | null;

export type MyPracticalResult = {
  session_id: string; session_code?: string | null; population?: string | null; level: string; submitted_at?: string | null; test_only?: boolean;
  final: PracticalFinal | null; signatures?: number | null; decided?: boolean | null; credential?: Credential;
};

export type SummaryRow = {
  registration_id: string; candidate_name?: string | null; email?: string | null; population?: string | null; candidate_code?: string | null;
  theory: { session_id: string; submitted_at?: string | null; raw_score?: number | null; max_score?: number | null; scaled_score?: number | null; band_code?: string | null; max_practical_level?: string | null; test_only?: boolean } | null;
  practical: { session_id: string; session_code?: string | null; level: string; submitted_at?: string | null; test_only?: boolean; final: PracticalFinal | null; signatures?: number | null; decided?: boolean | null } | null;
  credential?: Credential;
};

export type RaterRow = {
  rater_id: string; rater_code: string; rater_type?: string | null; is_active: boolean; user_id?: string | null; email?: string | null; display_name?: string | null;
  roles?: string[] | null; open?: number | null; completed?: number | null;
};
export type BoardPass = { pass_number: number; assignment_id?: string | null; rater_id?: string | null; rater_code?: string | null; rater_name?: string | null; status?: string | null; completed_at?: string | null };
export type BoardRow = {
  evidence_record_id: string; session_id: string; session_code?: string | null; candidate_name?: string | null; population?: string | null; level: string; test_only?: boolean;
  kind: "TASK" | "FREE_RESPONSE"; seq?: number | null; task_code?: string | null; submitted_at?: string | null;
  passes_needed: number; passes: BoardPass[]; state: "UNASSIGNED" | "PARTIAL" | "IN_RATING" | "AWAITING_THIRD" | "DONE" | string;
};

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new ExamError(classify(error.message), error.message);
  return data as T;
}

export const myPracticalResults = () => call<MyPracticalResult[]>("app_my_practical_results");
export const resultsSummary = (population?: string | null) => call<SummaryRow[]>("app_results_summary", { p_population: population || null });
export const raterPool = () => call<RaterRow[]>("app_rater_pool");
export const ratingBoard = (onlyOpen = true) => call<BoardRow[]>("app_rating_board", { p_only_open: onlyOpen });

/** Outcome a candidate or staff member should read from a final result. */
export function outcome(f: PracticalFinal | null | undefined): "pending" | "third" | "pass" | "fail" | "critical" {
  if (!f || f.state !== "FINAL") return f?.state === "AWAITING_THIRD_RATER" ? "third" : "pending";
  if (f.critical_failure) return "critical";
  return f.proposed_level ? "pass" : "fail";
}

type DecisionRow = {
  session_id: string; session_code?: string | null; candidate_name?: string | null; population?: string | null; level: string; test_only?: boolean;
  submitted_at?: string | null; final: PracticalFinal | null; decided?: boolean | null; signatures?: unknown[] | null;
};

/** Staff score summary; falls back to the decision queue (practical only) until app_results_summary exists. */
export async function loadSummary(population?: string | null): Promise<{ rows: SummaryRow[]; fallback: boolean }> {
  try {
    return { rows: (await resultsSummary(population)) ?? [], fallback: false };
  } catch (e) {
    if (!(e instanceof ExamError) || e.code !== "NOT_READY") throw e;
  }
  const q = await call<DecisionRow[]>("app_decision_queue");
  const rows = (q ?? []).filter((r) => !population || r.population === population).map<SummaryRow>((r) => ({
    registration_id: r.session_id, candidate_name: r.candidate_name, population: r.population, theory: null, credential: null,
    practical: { session_id: r.session_id, session_code: r.session_code, level: r.level, submitted_at: r.submitted_at, test_only: r.test_only, final: r.final, signatures: r.signatures?.length ?? 0, decided: r.decided },
  }));
  return { rows, fallback: true };
}

export type SummaryState = ReturnType<typeof outcome> | "none";
export const summaryState = (r: SummaryRow): SummaryState => (r.practical ? outcome(r.practical.final) : "none");

export function filterSummary(rows: SummaryRow[], q: { state?: string; level?: string; search?: string }) {
  const s = q.search?.trim().toLowerCase();
  return rows.filter((r) =>
    (!q.state || summaryState(r) === q.state)
    && (!q.level || r.practical?.level === q.level || r.theory?.max_practical_level === q.level)
    && (!s || [r.candidate_name, r.email, r.candidate_code, r.practical?.session_code].some((v) => v?.toLowerCase().includes(s))));
}

/** Integrity reviews the candidate has been told about, with the letters both ways. */
export type MyCase = {
  id: string; type: string; status: "reviewing" | "upheld" | "dismissed"; code: string | null; appeal_deadline: string | null; decision: string | null; decided_at: string | null;
  log: { kind: "NOTIFIED" | "REPLY"; body: string; at: string }[] | null;
};
export const myCases = () => call<MyCase[]>("app_my_cases").then((r) => r ?? []).catch(() => [] as MyCase[]);
