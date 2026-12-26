"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

const ACTIONS = ["REOPEN", "REVOKE", "SUSPEND", "REINSTATE", "CORRECT"];

/** First board member: ask for a change to a certificate or a signed result. */
export async function boardRequestAction(f: FormData): Promise<ActionResult> {
  await requireRole(["EXAM_BOARD"]);
  const { t } = await getT();
  const action = String(f.get("action") ?? ""), target = String(f.get("target") ?? "");
  if (!ACTIONS.includes(action) || !UUID.test(target)) return { error: t("adm.err.BAD_PARAM") };
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("app_board_request", {
    p_action: action, p_target: target, p_reason: String(f.get("reason") ?? "").trim(),
    p_payload: action === "CORRECT" ? { holder_name: String(f.get("holder_name") ?? "").trim(), holder_year_of_birth: String(f.get("holder_year") ?? "").trim() } : {},
  });
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/chung-chi");
  return { ok: t("bd.sent") };
}

/** Second board member confirms or declines; the person who asked may only withdraw. */
export async function boardConfirmAction(requestId: string, accept: boolean): Promise<ActionResult> {
  await requireRole(["EXAM_BOARD"]);
  const { t } = await getT();
  if (!UUID.test(requestId)) return { error: t("adm.err.BAD_PARAM") };
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("app_board_confirm", { p_request_id: requestId, p_accept: accept });
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/chung-chi");
  revalidatePath("/quan-tri/ket-luan");
  return { ok: t("desk.saved") };
}
