import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import { inTurn } from "@/lib/gate";
import type { ItemTranslation } from "./translations";

/**
 * Candidate theory-exam API. Every call runs under the candidate's own session;
 * the RPCs (owned by the DB workstream) check that the caller owns the session
 * and never return answer keys or rationales.
 */

export type LocalText = { en?: string; vi?: string } | string;
export type ExamOption = { key: string; text: LocalText };
export type ExamAnswer =
  | { selected: string[] }
  | { statements: { id: string | number; value: boolean }[] }
  | { text: string };
export type ExamItem = {
  position: number;
  item_id: string;
  item_type?: string | null;
  stem: { en?: string; vi?: string; exhibit_en?: string; exhibit_vi?: string } | string;
  options: ExamOption[] | null;
  component?: string | null;
  component_title?: { vi?: string; en?: string } | null;
  answer: ExamAnswer | null;
  is_flagged: boolean;
};
export type ExamSession = {
  session_id: string;
  status: string;
  population: string;
  /** Null until the candidate passes the device test and check-in; the items are empty until then. */
  started_at: string | null;
  deadline: string;
  submitted_at: string | null;
  test_only?: boolean;
  items: ExamItem[];
  /** Approved translations into the candidate's language (not vi/en), by item_id. Added by the page. */
  translations?: Record<string, ItemTranslation>;
  /** Native name of that language, for the language switch. */
  translationLabel?: string;
};
export type TheoryResult = {
  session_id: string;
  population: string;
  submitted_at: string | null;
  raw_score: number;
  max_score: number;
  scaled_score?: number | null;
  eligible?: boolean;
  selectable_levels?: string[] | null;
  test_only?: boolean;
  by_domain: Record<string, { correct: number; total: number }> | null;
  max_practical_level: string | null;
  band_code: string | null;
};

export function textOf(t: LocalText | undefined | null, lang: "vi" | "en" = "vi"): string {
  if (!t) return "";
  if (typeof t === "string") return t;
  return (lang === "vi" ? t.vi || t.en : t.en || t.vi) ?? "";
}

/** Error codes from the exam RPCs; the UI translates them (messages exam.errors.*). */
export const EXAM_ERROR_CODES = [
  "NO_BOOKING", "PAYMENT_REQUIRED", "NOT_EXAM_DAY", "TOO_EARLY", "TOO_LATE", "CONSENT_WITHDRAWN", "SLOT_ENDED", "SESSION_PAUSED", "TOO_MANY_CALLS", "PROFILE_REQUIRED", "MILESTONE_LOCKED", "NOTE_REQUIRED", "FILE_QUARANTINED", "CHECKIN_REQUIRED", "PRIVACY_CONSENT_REQUIRED",
  "BIRTH_DATE_REQUIRED", "GUARDIAN_CONSENT_REQUIRED", "GUARDIAN_DETAILS_REQUIRED", "OFFICIAL_ALREADY_TAKEN", "NO_OFFICIAL_FORM",
  "OFFICIAL_IN_PROGRESS", "TRIAL_CLOSED", "WRONG_ACCESS_CODE", "TRIAL_ATTEMPTS_USED",
  "NOT_AUTHENTICATED", "UNKNOWN_POPULATION", "NO_THEORY_BLUEPRINT", "NO_APPROVED_FORM", "NOT_FOUND",
  "SESSION_CLOSED", "TIME_UP", "ITEM_NOT_IN_SESSION", "BAD_ANSWER_FORMAT", "UNKNOWN_OPTION",
  "ALREADY_SUBMITTED", "SUPPORT_REQUIRED", "SUPPORT_PENDING", "REASON_REQUIRED", "CONSENT_REQUIRED", "CASE_CLOSED", "FORBIDDEN", "NOT_READY", "OTHER",
] as const;
export type ExamErrorCode = (typeof EXAM_ERROR_CODES)[number];

export function classify(message: string): ExamErrorCode {
  for (const code of EXAM_ERROR_CODES) if (message.includes(code)) return code;
  if (/does not exist|could not find the function/i.test(message)) return "NOT_READY";
  if (/no (approved|sealed) form|NO_FORM/i.test(message)) return "NO_APPROVED_FORM";
  if (/deadline|time.?up|expired/i.test(message)) return "TIME_UP";
  if (/submitted/i.test(message)) return "ALREADY_SUBMITTED";
  if (/not.*own|forbidden|permission/i.test(message)) return "FORBIDDEN";
  return "OTHER";
}

export class ExamError extends Error {
  constructor(public code: ExamErrorCode, public detail: string) {
    super(`${code}: ${detail}`);
  }
}

/** The database had no free connection, or cancelled the call to protect itself: nothing was changed. */
const overloaded = (e: { code?: string; message: string }) => /^(PGRST00[0-3]|57014|55P03|53300|40P01)$/.test(e.code ?? "") || /fetch failed/i.test(e.message);

/** Calls an exam function; when the database is too busy it waits a moment and asks again. */
export async function examCall<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const supabase = await createUserClient();
  let { data, error } = await supabase.rpc(fn, args);
  for (let n = 0; error && overloaded(error) && n < 2; n++) {
    await new Promise((r) => setTimeout(r, 400 * (n + 1) + Math.random() * 600));
    ({ data, error } = await supabase.rpc(fn, args));
  }
  if (error) throw new ExamError(classify(error.message), error.message);
  return data as T;
}

const call = examCall;

export type OfficialExam = {
  population: string; reason: string | null; candidate_code: string; booking_code: string; exam_date: string; start_time: string; end_time: string;
  checkin_time: string; center_name: string; session_id: string | null;
};
export type TrialRound = { code: string; title: string; populations: string[]; needs_code: boolean; max_attempts: number | null; closes_at: string | null; needs_guardian: boolean };
export type ExamAccess = { minor: boolean | null; guardian_ok: boolean; official: OfficialExam[]; trials: TrialRound[] };

/** What the signed-in candidate may start: official bookings (with the reason if not yet) and open practice rounds. */
export const examAccess = () => call<ExamAccess>("app_exam_access", {});

export type StartRequest = {
  population: string; mode: "OFFICIAL" | "TRIAL"; round?: string | null; accessCode?: string | null;
  guardian?: { name: string; relation: string; phone: string; consent: boolean } | null;
};
/** Opens the paper without starting the clock. The database decides whether the candidate may enter. */
export const startTheory = (r: StartRequest) =>
  inTurn("start", 4, () => call<{ session_id: string; duration_minutes: number; started_at: string; deadline: string; item_count: number }>(
    "app_exam_start", { p_population: r.population, p_mode: r.mode, p_round: r.round ?? null, p_access_code: r.accessCode ?? null, p_guardian: r.guardian ?? null, p_begin: false }));

/** Starts the clock, after the device test and check-in. Calling it again changes nothing. */
export const beginTheory = (sessionId: string) => call<{ started_at: string; deadline: string }>("app_theory_begin", { p_session_id: sessionId });

export const loadSession = (sessionId: string) =>
  call<ExamSession>("app_theory_session", { p_session_id: sessionId });

export const saveAnswer = (sessionId: string, itemId: string, answer: ExamAnswer | null, flagged: boolean) =>
  call<null>("app_theory_save", { p_session_id: sessionId, p_item_id: itemId, p_answer: answer, p_flagged: flagged });

export const submitTheory = (sessionId: string) =>
  inTurn("submit", 4, () => call<TheoryResult>("app_theory_submit", { p_session_id: sessionId }));

export const myTheoryResults = () => call<TheoryResult[]>("app_my_theory_results", {});
