"use server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { examErrorText, getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { validSeq } from "@/lib/exam/validate";
import { openPractical } from "@/lib/exam/open-practical";
import { assignLevel, beginPractical, milestones, practicalOptions, requestDefense, saveMilestone, startPractical, type Milestone } from "@/lib/exam/practical";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/** Starts the clock once check-in is done and hands the paper over in the same answer. */
export async function beginPracticalAction(sessionId: string) {
  const { t } = await getT();
  if (!UUID.test(sessionId)) return { error: t("exam.errParam") };
  try {
    await beginPractical(sessionId);
    const paper = await openPractical(sessionId);
    return paper ? { session: paper } : { error: t("exam.errOpen") };
  } catch (e) {
    return { error: await examErrorText(e, "exam.errStart") };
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

export async function loadMilestonesAction(sessionId: string): Promise<Milestone[]> {
  return UUID.test(sessionId) ? milestones(sessionId) : [];
}

export async function saveMilestoneAction(sessionId: string, seq: number, no: number, note: string): Promise<{ error?: string }> {
  if (!UUID.test(sessionId) || !validSeq(seq) || !validSeq(no) || typeof note !== "string") return { error: (await getT()).t("exam.errParam") };
  try {
    await saveMilestone(sessionId, seq, no, note);
    return {};
  } catch (e) {
    return { error: await examErrorText(e, "exam.errSave") };
  }
}

/** Books, moves (new id) or cancels (null) the practical exam session. */
export async function bookPracticalAction(slotId: string | null): Promise<{ ok?: string; error?: string }> {
  const { t } = await getT();
  if (!(await getSessionUser())) return { error: t("exam.errors.NOT_AUTHENTICATED") };
  if (slotId !== null && !UUID.test(slotId)) return { error: t("desk.e.SESSION_NOT_FOUND") };
  const { error } = await (await createUserClient()).rpc("app_practical_book", { p_slot: slotId });
  return error ? { error: rpcError(t, error) } : { ok: t("gate.pbSaved") };
}
