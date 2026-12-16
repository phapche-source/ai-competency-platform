"use server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { examErrorText, getT } from "@/i18n/server";
import { assignLevel, practicalOptions, savePractical, startPractical, submitPractical, uploadSubmissionFile, type Submission } from "@/lib/exam/practical";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FILE = 20 * 1024 * 1024;
const TYPES = /^(application\/(pdf|zip|x-zip-compressed|msword|vnd\.openxmlformats-officedocument\.[\w.]+|vnd\.ms-excel|vnd\.ms-powerpoint)|image\/(png|jpeg|webp)|text\/(plain|csv|markdown))$/;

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

function validSubmission(x: unknown): x is Submission {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return typeof o.text === "string" && o.text.length <= 60_000 && typeof o.ai_log === "string" && o.ai_log.length <= 60_000
    && typeof o.declaration === "boolean" && Array.isArray(o.files) && o.files.length <= 20 && o.files.every((f) => typeof f === "string" && f.length < 300);
}

export async function savePracticalAction(sessionId: string, payload: Submission) {
  if (!UUID.test(sessionId) || !validSubmission(payload)) return { ok: false as const, error: (await getT()).t("exam.errParam") };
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
  const file = form.get("file");
  if (!user || !UUID.test(sessionId) || !(file instanceof File) || !file.size || file.size > MAX_FILE || !TYPES.test(file.type))
    return { ok: false as const, error: (await getT()).t("prac.fileHint") };
  try {
    return { ok: true as const, path: await uploadSubmissionFile(user.id, sessionId, file), name: file.name };
  } catch (e) {
    return { ok: false as const, error: await examErrorText(e, "exam.errSave") };
  }
}

export async function submitPracticalAction(sessionId: string, payload: Submission) {
  const { t } = await getT();
  if (!UUID.test(sessionId) || !validSubmission(payload)) return { error: t("exam.errParam") };
  if (!payload.declaration) return { error: t("prac.needDeclaration") };
  try {
    await savePractical(sessionId, payload);
    await submitPractical(sessionId);
  } catch (e) {
    return { error: await examErrorText(e, "exam.errSubmit") };
  }
  redirect(`/thuc-hanh/${sessionId}?submitted=1`);
}
