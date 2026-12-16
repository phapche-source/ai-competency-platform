import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import { classify, ExamError, type ExamItem } from "./theory";

export type PracticalTask = {
  task_id: string; task_code: string; level_code: string; title_vi: string; title_en: string;
  duration_text: string | null; supervision_mode: string | null;
};
export type PracticalOptions = {
  theory_session_id: string | null; M: number | null; max_level: string | null; selectable_levels: string[];
  population: string | null; tasks: PracticalTask[];
};
export type Submission = { text: string; files: string[]; ai_log: string; declaration: boolean; saved_at?: string | null; submitted_at?: string | null };
export type PracticalSession = {
  session_id: string; level: string; deadline: string; test_only: boolean;
  task: {
    title_vi: string; title_en: string; scenario_vi: string | null; scenario_en: string | null; expected_outputs: string | null;
    deliverables: unknown; permitted_ai_tools: string[] | null; prohibited_actions: string | null; input_materials_ref: string | null;
  };
  mcq: ExamItem[];
  submission: Submission | null;
};

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new ExamError(classify(error.message), error.message);
  return data as T;
}

export const practicalOptions = () => call<PracticalOptions>("app_practical_options");
export const startPractical = (level: string, taskId: string) =>
  call<{ session_id: string; deadline: string }>("app_practical_start", { p_level: level, p_task_id: taskId });
export const loadPractical = (sessionId: string) => call<PracticalSession | null>("app_practical_session", { p_session_id: sessionId });
export const savePractical = (sessionId: string, payload: Submission) => call<unknown>("app_practical_save", { p_session_id: sessionId, p_payload: payload });
export const submitPractical = (sessionId: string) => call<unknown>("app_practical_submit", { p_session_id: sessionId });

export async function uploadSubmissionFile(userId: string, sessionId: string, file: File) {
  const supabase = await createUserClient();
  const safe = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "_").slice(-80) || "file";
  const path = `${userId}/${sessionId}/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("practical-submissions").upload(path, file, { contentType: file.type || "application/octet-stream" });
  if (error) throw new ExamError(/Bucket not found|row-level/i.test(error.message) ? "NOT_READY" : "OTHER", error.message);
  return path;
}

/** Level and task are assigned by the system from the theory result; the candidate only confirms. */
export function assignLevel(opts: { max_level: string | null; selectable_levels: string[]; tasks: { level_code: string }[] }) {
  const withTasks = (l: string) => opts.tasks.some((x) => x.level_code === l);
  if (opts.max_level && opts.selectable_levels.includes(opts.max_level) && withTasks(opts.max_level)) return opts.max_level;
  return [...opts.selectable_levels].reverse().find(withTasks) ?? null;
}
