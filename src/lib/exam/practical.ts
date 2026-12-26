import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import { inTurn } from "@/lib/gate";
import type { Scan } from "@/lib/work/scan";
import { examCall, ExamError, type ExamItem } from "./theory";

export type PracticalTask = {
  task_id: string; task_code: string; level_code: string; title_vi: string; title_en: string;
  duration_text: string | null; supervision_mode: string | null;
};
export type PracticalOptions = {
  theory_session_id: string | null; M: number | null; max_level: string | null; selectable_levels: string[];
  population: string | null; tasks: PracticalTask[];
  /** The practical exam already started from this theory result, if any. */
  practical?: { session_id: string; level: string; open: boolean } | null;
  /** Length of the supervised part per level, as the clock will count it. */
  minutes?: Record<string, number> | null;
};
export type Submission = { text: string; files: string[]; ai_log: string; declaration: boolean; saved_at?: string | null; submitted_at?: string | null };
export type TaskContent = {
  task_code?: string | null; title_vi: string; title_en: string; scenario_vi: string | null; scenario_en: string | null; expected_outputs: string | null;
  deliverables: unknown; permitted_ai_tools: string[] | null; prohibited_actions: string | null; input_materials_ref: string | null;
};
export type TaskWork = { text: string; files: string[]; ai_log: string };
export type TaskSlot = {
  seq: number; component_type: string | null; component_title: { vi?: string; en?: string } | null; marks: number | null;
  opens_at: string | null; due_at: string; status: "open" | "submitted" | string;
  task: TaskContent | null;
  submission: (Partial<TaskWork> & { saved_at?: string | null; submitted_at?: string | null }) | null;
  defense: { scheduled_at: string | null; meeting_url: string | null; status: string; preferred_at?: string | null } | null;
};
export type PracticalSession = {
  session_id: string; status?: string; level: string;
  /** Null until check-in is done: the clock has not started and no question is sent yet. */
  started_at?: string | null; deadline: string; test_only: boolean;
  task: TaskContent | null;
  tasks?: TaskSlot[] | null;
  mcq: ExamItem[];
  submission: (Partial<Submission> & { saved_at?: string | null; submitted_at?: string | null }) | null;
};

/** Older sessions (before multi-task) have no tasks[]; present them as one slot so the runner has a single shape. */
export function taskSlots(s: PracticalSession): TaskSlot[] {
  if (s.tasks?.length) return [...s.tasks].sort((a, b) => a.seq - b.seq);
  return [{
    seq: 1, component_type: null, component_title: null, marks: null, opens_at: s.started_at ?? null, due_at: s.deadline, status: "open",
    task: s.task, defense: null,
    submission: s.submission ? { text: s.submission.text, files: s.submission.files, ai_log: s.submission.ai_log, saved_at: s.submission.saved_at } : null,
  }];
}
export const isProjectTask = (t: Pick<TaskSlot, "component_type">) => !!t.component_type?.endsWith("PROJECT_DEFENSE");

const call = <T,>(fn: string, args: Record<string, unknown> = {}) => examCall<T>(fn, args);

export type PracticalSchedule = {
  eligible: boolean; framework?: string;
  booking?: { id: string; date: string; start: string; end: string; center: string; address: string; room: string | null; seat_no: number | null; identity: string; can_change: boolean } | null;
  slots: { id: string; date: string; start: string; end: string; center: string; address: string; remaining: number }[];
};
export const practicalSchedule = () => call<PracticalSchedule>("app_practical_schedule");
export const practicalOptions = () => call<PracticalOptions>("app_practical_options");
export const startPractical = (level: string, taskId: string) =>
  inTurn("start", 4, () => call<{ session_id: string; deadline: string }>("app_practical_start", { p_level: level, p_task_id: taskId }));
/** Starts the clock after check-in and draws the questions; calling it again changes nothing. */
export const beginPractical = (sessionId: string) =>
  inTurn("start", 4, () => call<{ started_at: string; deadline: string }>("app_practical_begin", { p_session_id: sessionId }));
export const loadPractical = (sessionId: string) => call<PracticalSession | null>("app_practical_session", { p_session_id: sessionId });
export type SavePayload = { declaration?: boolean; seq?: number } & Partial<TaskWork>;
export const savePractical = (sessionId: string, payload: SavePayload) => call<unknown>("app_practical_save", { p_session_id: sessionId, p_payload: payload });
export const submitPractical = (sessionId: string) =>
  inTurn("submit", 4, () =>
    call<{ ok: boolean; status?: string; already_submitted?: boolean; tasks?: { seq: number; status: string }[] }>("app_practical_submit", { p_session_id: sessionId }));
export const submitPracticalTask = (sessionId: string, seq: number) =>
  call<{ ok: boolean; seq: number; submitted_at: string | null }>("app_practical_submit_task", { p_session_id: sessionId, p_seq: seq });
export const requestDefense = (sessionId: string, seq: number, preferredAt: string) =>
  call<{ ok: boolean; status: string }>("app_defense_request", { p_session_id: sessionId, p_seq: seq, p_preferred_at: preferredAt });

export type UploadPolicy = { max_mb: number; exts: string[]; retention_months: number };
/** Limits set by the Exam Board; the built-in ones apply until app_162 has run on the database. */
export async function uploadPolicy(): Promise<UploadPolicy> {
  const { data } = await (await createUserClient()).rpc("app_upload_policy");
  return (data as UploadPolicy | null) ?? { max_mb: 20, exts: ["pdf", "docx", "xlsx", "pptx", "doc", "xls", "ppt", "png", "jpg", "jpeg", "webp", "txt", "csv", "md", "zip", "mp4", "webm", "mov"], retention_months: 24 };
}

export async function uploadSubmissionFile(userId: string, sessionId: string, seq: number, file: File, checked?: Scan) {
  const supabase = await createUserClient();
  const safe = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "_").slice(-80) || "file";
  const path = `${userId}/${sessionId}/${seq}/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("practical-submissions").upload(path, file, { contentType: file.type || "application/octet-stream" });
  if (error) throw new ExamError(/Bucket not found|row-level/i.test(error.message) ? "NOT_READY" : "OTHER", error.message);
  // The receipt shows this checksum. A failure here must not lose the file: staff check it again when they open it.
  if (checked) await supabase.rpc("app_file_record", { p_path: path, p_size: checked.size, p_sha256: checked.sha256, p_verdict: checked.verdict, p_findings: checked.findings });
  return path;
}

/** Level and task are assigned by the system from the theory result; the candidate only confirms. */
export function assignLevel(opts: { max_level: string | null; selectable_levels: string[]; tasks: { level_code: string }[] }) {
  const withTasks = (l: string) => opts.tasks.some((x) => x.level_code === l);
  if (opts.max_level && opts.selectable_levels.includes(opts.max_level) && withTasks(opts.max_level)) return opts.max_level;
  return [...opts.selectable_levels].reverse().find(withTasks) ?? null;
}
