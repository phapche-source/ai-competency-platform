"use server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { examErrorText, getT } from "@/i18n/server";
import { ExamError } from "@/lib/exam/theory";
import {
  assignLevel, practicalOptions, requestDefense, savePractical, startPractical, submitPractical, submitPracticalTask,
  uploadSubmissionFile, type SavePayload,
} from "@/lib/exam/practical";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FILE = 20 * 1024 * 1024;
const TYPES = /^(application\/(pdf|zip|x-zip-compressed|msword|vnd\.openxmlformats-officedocument\.[\w.]+|vnd\.ms-excel|vnd\.ms-powerpoint)|image\/(png|jpeg|webp)|text\/(plain|csv|markdown)|video\/(mp4|webm|quicktime))$/;
const validSeq = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 20;

export async function startPracticalAction(_prev: { error?: string } | undefined, form: FormData) {
  const { t } = await getT();
  if (!(await getSessionUser())) redirect("/dang-nhap?next=/thuc-hanh");
  if (form.get("agree") !== "on") return { error: t("prac.errAgree") };
  let id: string;
  try {
    const opts = await practicalOptions();
    const wanted = String(form.get("level") ?? "");
    const level = opts.selectable_levels.includes(wanted) && opts.tasks.some((x) => x.level_code === wanted) ? wanted : assignLevel(opts);
    const pool = opts.tasks.filter((x) => x.level_code === level);
    if (!level || !pool.length) return { error: t("prac.noTasks") };
    const task = pool[crypto.getRandomValues(new Uint32Array(1))[0] % pool.length];
    id = (await startPractical(level, task.task_id)).session_id;
  } catch (e) {
    return { error: await examErrorText(e, "exam.errStart") };
  }
  redirect(`/thuc-hanh/${id}`);
}

function validPayload(x: unknown): x is SavePayload {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  if (o.declaration !== undefined && typeof o.declaration !== "boolean") return false;
  if (o.seq !== undefined && !validSeq(o.seq)) return false;
  if (o.text !== undefined && (typeof o.text !== "string" || o.text.length > 60_000)) return false;
  if (o.ai_log !== undefined && (typeof o.ai_log !== "string" || o.ai_log.length > 60_000)) return false;
  if (o.files !== undefined && (!Array.isArray(o.files) || o.files.length > 20 || !o.files.every((f) => typeof f === "string" && f.length < 300))) return false;
  if ((o.text !== undefined || o.files !== undefined || o.ai_log !== undefined) && o.seq === undefined) return false;
  return true;
}

export async function savePracticalAction(sessionId: string, payload: SavePayload) {
  if (!UUID.test(sessionId) || !validPayload(payload)) return { ok: false as const, error: (await getT()).t("exam.errParam") };
  try {
    await savePractical(sessionId, payload);
    return { ok: true as const, at: new Date().toISOString() };
  } catch (e) {
    return { ok: false as const, error: await examErrorText(e, "exam.errSave") };
  }
}

export async function uploadPracticalFileAction(form: FormData) {
  const user = await getSessionUser();
  const sessionId = String(form.get("sessionId") ?? "");
  const seq = Number(form.get("seq"));
  const file = form.get("file");
  if (!user || !UUID.test(sessionId) || !validSeq(seq) || !(file instanceof File) || !file.size || file.size > MAX_FILE || !TYPES.test(file.type))
    return { ok: false as const, error: (await getT()).t("prac.fileHint") };
  try {
    return { ok: true as const, path: await uploadSubmissionFile(user.id, sessionId, seq, file), name: file.name };
  } catch (e) {
    return { ok: false as const, error: await examErrorText(e, "exam.errSave") };
  }
}

/** Submit one task early; the rest of the session stays open. */
export async function submitTaskAction(sessionId: string, payload: SavePayload) {
  if (!UUID.test(sessionId) || !validPayload(payload) || !validSeq(payload.seq)) return { ok: false as const, error: (await getT()).t("exam.errParam") };
  try {
    try {
      await savePractical(sessionId, payload);
    } catch (e) {
      // Past the task window the last autosaved version is what gets submitted.
      if (!(e instanceof ExamError) || e.code !== "TIME_UP") throw e;
    }
    const r = await submitPracticalTask(sessionId, payload.seq);
    return { ok: true as const, at: r.submitted_at ?? new Date().toISOString() };
  } catch (e) {
    return { ok: false as const, error: await examErrorText(e, "exam.errSubmit") };
  }
}

export async function requestDefenseAction(sessionId: string, seq: number, preferredAt: string) {
  const { t } = await getT();
  const at = new Date(preferredAt);
  if (!UUID.test(sessionId) || !validSeq(seq) || Number.isNaN(at.getTime()) || at.getTime() < Date.now()) return { ok: false as const, error: t("prac.dfBadTime") };
  try {
    const r = await requestDefense(sessionId, seq, at.toISOString());
    return { ok: true as const, status: r.status };
  } catch (e) {
    return { ok: false as const, error: await examErrorText(e, "exam.errSave") };
  }
}

const ignoreTimeUp = (e: unknown) => {
  if (!(e instanceof ExamError) || e.code !== "TIME_UP") throw e;
};

/**
 * Final submit. `pending` is the unsaved work of every still-open task, saved first.
 * For L4/L5 the DB may answer PARTIAL: Part 1 and the 2-hour tasks close while the 2-day project stays open.
 */
export async function submitPracticalAction(sessionId: string, declaration: boolean, pending: SavePayload[]) {
  const { t } = await getT();
  if (!UUID.test(sessionId) || !Array.isArray(pending) || pending.length > 20 || !pending.every(validPayload)) return { error: t("exam.errParam") };
  let partial = false;
  try {
    // Without the declaration the database accepts the work only once the time is over.
    if (declaration) await savePractical(sessionId, { declaration: true }).catch(ignoreTimeUp);
    for (const p of pending) {
      try { await savePractical(sessionId, p); } catch { /* a task already past its window or submitted keeps its last saved version */ }
    }
    const r = await submitPractical(sessionId);
    partial = r.status === "PARTIAL";
  } catch (e) {
    if (e instanceof ExamError && e.detail.includes("DECLARATION_REQUIRED")) return { error: t("prac.needDeclaration") };
    return { error: await examErrorText(e, "exam.errSubmit") };
  }
  redirect(`/thuc-hanh/${sessionId}${partial ? "?partial=1" : "?submitted=1"}`);
}
