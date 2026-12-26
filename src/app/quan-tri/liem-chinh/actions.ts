"use server";
import { CHECKIN_ROLES, requireRole } from "@/lib/auth";
import { callRpc, orNull, text } from "@/lib/admin-rpc";
import type { ActionResult } from "@/lib/rpc-error";

const call = async (fn: string, args: Record<string, unknown>) => { await requireRole(CHECKIN_ROLES); return callRpc(fn, args, "/quan-tri/liem-chinh"); };

export async function caseStepAction(f: FormData): Promise<ActionResult> {
  return call("app_case_step", { p_id: text(f, "id"), p_step: text(f, "step"), p_note: text(f, "note") });
}
export async function proposeAction(f: FormData): Promise<ActionResult> {
  return call("app_case_propose", { p_id: text(f, "id"), p_status: text(f, "status"), p_decision: text(f, "decision"), p_rule: text(f, "rule") });
}
export async function signCaseAction(f: FormData): Promise<ActionResult> {
  return call("app_case_sign", { p_id: text(f, "id"), p_agree: text(f, "agree") === "1", p_note: orNull(f, "note") });
}
