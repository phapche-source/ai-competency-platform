"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { suggestMarks } from "@/lib/ai/mark";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

export async function scoreAction(assignmentId: string, levels: Record<string, string>, critical: boolean, rationale: string) {
  await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const { t } = await getT();
  const ok = UUID.test(assignmentId) && Object.keys(levels).length <= 40
    && Object.entries(levels).every(([k, v]) => /^[\w.-]{1,40}$/.test(k) && /^[\w.-]{1,20}$/.test(v));
  if (!ok || rationale.trim().length < 10 || rationale.length > 8000) return { error: t("adm.rtNeedAll") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_rater_score", {
    p_assignment_id: assignmentId, p_criterion_levels: levels, p_critical_failure: critical, p_rationale: rationale.trim(),
  });
  if (error) return { error: /does not exist|could not find/i.test(error.message) ? t("adm.rtNotReady") : error.message };
  revalidatePath("/quan-tri/cham-thi");
  const mod = (data as { moderation?: string } | null)?.moderation;
  const modText = mod === "agreed" || mod === "resolved_by_third_rater" ? t("adm.rtModAgreed")
    : mod === "third_rater_assigned" ? t("adm.rtModThird")
    : mod === "third_rater_needed_none_available" ? t("adm.rtModNone") : t("adm.rtModPending");
  return { ok: true, message: t("adm.rtSaved", { mod: modText }) };
}

export async function scoreFreeAction(assignmentId: string, points: Record<string, number>, rationale: string) {
  await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const { t } = await getT();
  const ok = UUID.test(assignmentId) && Object.keys(points).length <= 40
    && Object.entries(points).every(([k, v]) => UUID.test(k) && Number.isFinite(v) && v >= 0 && v <= 100);
  if (!ok || rationale.trim().length < 10 || rationale.length > 8000) return { error: t("adm.rtNeedAll") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_rater_score_free", { p_assignment_id: assignmentId, p_points: points, p_rationale: rationale.trim() });
  if (error) return { error: /does not exist|could not find/i.test(error.message) ? t("adm.rtNotReady") : error.message };
  revalidatePath("/quan-tri/cham-thi");
  const mod = (data as { moderation?: string } | null)?.moderation;
  const modText = mod === "agreed" || mod === "resolved_by_third_rater" ? t("adm.rtModAgreed")
    : mod === "third_rater_assigned" ? t("adm.rtModThird")
    : mod === "third_rater_needed_none_available" ? t("adm.rtModNone") : t("adm.rtModPending");
  return { ok: true, message: t("adm.rtSaved", { mod: modText }) };
}

export type Draft = { levels?: Record<string, string>; points?: Record<string, string>; critical?: boolean; rationale?: string };

/** Autosave of unfinished marks; only the assigned rater can read them back. */
export async function saveDraftAction(assignmentId: string, draft: Draft): Promise<{ savedAt?: string; error?: string }> {
  await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const { t } = await getT();
  if (!UUID.test(assignmentId)) return { error: t("adm.err.BAD_PARAM") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_rater_draft_save", { p_assignment_id: assignmentId, p_draft: draft });
  if (error) return { error: rpcError(t, error) };
  return { savedAt: (data as { saved_at: string }).saved_at };
}

export async function signDecisionAction(sessionId: string, fingerprint: string | null) {
  await requireRole(["EXAM_BOARD"]);
  const { t } = await getT();
  if (!UUID.test(sessionId)) return { error: t("adm.err.BAD_PARAM") };
  const supabase = await createUserClient();
  // The fingerprint names the score version shown on screen; the database refuses if the score moved since.
  const { data, error } = await supabase.rpc("app_decision_sign", { p_session_id: sessionId, p_fingerprint: fingerprint });
  if (error) {
    if (error.message.includes("SCORE_CHANGED")) { revalidatePath("/quan-tri/ket-luan"); return { error: t("ops.dcScoreChanged") }; }
    if (error.message.includes("MISSING_TASKS")) return { error: t("ops.dcIncomplete") };
    return { error: rpcError(t, error) };
  }
  // No revalidation here: the row would leave the list at once and take the answer below with it.
  const r = data as { status?: string; credential_status?: string } | null;
  return { ok: true, status: r?.status ?? null, credential: r?.credential_status ?? null };
}

/** Send one finished marking back to its rater. Existing signatures on the paper are cleared by the database. */
export async function returnRatingAction(f: FormData): Promise<ActionResult> {
  await requireRole(["EXAM_BOARD", "CHIEF_RATER"]);
  const { t } = await getT();
  const id = String(f.get("session_id") ?? "");
  const [seq, pass] = String(f.get("pick") ?? "").split(":");
  if (!UUID.test(id) || !/^\d*$/.test(seq) || !/^[123]$/.test(pass ?? "")) return { error: t("adm.err.BAD_PARAM") };
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("app_rating_return", {
    p_session_id: id, p_seq: seq ? Number(seq) : null, p_pass: Number(pass), p_reason: String(f.get("reason") ?? "").trim(),
  });
  if (error) return { error: rpcError(t, error) };
  return { ok: t("bd.retOk") };
}

/** The AI's opinion on a paper this rater has already marked. Off by default: every call costs money. */
export async function aiMarkAction(f: FormData): Promise<ActionResult> {
  await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const { t } = await getT();
  const id = String(f.get("id") ?? "");
  if (!UUID.test(id)) return { error: t("adm.err.BAD_PARAM") };
  const supabase = await createUserClient();
  const [paper, aids] = await Promise.all([supabase.rpc("app_rater_paper", { p_assignment_id: id }), supabase.rpc("app_rater_aids", { p_assignment_id: id })]);
  const error = paper.error ?? aids.error;
  if (error) return { error: rpcError(t, error) };
  if (!aids.data.ai_on || paper.data.status !== "COMPLETED" || paper.data.kind !== "TASK") return { error: t("wk.e.AI_MARKING_OFF") };
  if (!process.env.ANTHROPIC_API_KEY) return { error: t("mr.aiFail") };
  try {
    const { task, submission, rubric } = paper.data;
    const { result, model } = await suggestMarks([task?.title_vi ?? task?.title_en, task?.scenario_vi ?? task?.scenario_en, task?.expected_outputs].filter(Boolean).join("\n\n"), submission?.text ?? "", rubric?.criteria ?? []);
    const saved = await supabase.rpc("app_ai_mark_save", { p_assignment_id: id, p_model: model, p_result: result });
    if (saved.error) return { error: rpcError(t, saved.error) };
  } catch (e) {
    console.error("ai marking", e instanceof Error ? e.message : e);
    return { error: t("mr.aiFail") };
  }
  revalidatePath("/quan-tri/cham-thi/[assignmentId]", "page");
  return { ok: t("desk.saved"), refreshed: true };
}
