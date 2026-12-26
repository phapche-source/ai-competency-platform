"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { TASK_EDIT, TASK_VIEW, type TaskPayload } from "./shared";

export async function saveTaskAction(payload: TaskPayload): Promise<ActionResult & { id?: string }> {
  await requireRole(TASK_EDIT);
  const { t } = await getT();
  if (payload.id && !UUID.test(payload.id)) return { error: t("desk.e.TASK_NOT_FOUND") };
  if (JSON.stringify(payload).length > 200_000) return { error: t("desk.e.MISSING_REQUIRED_FIELDS") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_practical_task_save", { p_payload: payload });
  if (error) return { error: rpcError(t, error) };
  const r = data as { id: string; task_code: string; version: number };
  revalidatePath("/quan-tri/nhiem-vu");
  return { ok: t("tk.okSaved", { code: r.task_code, v: r.version }), id: r.id };
}

export async function moveTaskAction(f: FormData): Promise<ActionResult> {
  await requireRole(TASK_VIEW);
  const { t } = await getT();
  const id = String(f.get("id") ?? ""), to = String(f.get("to") ?? "");
  if (!UUID.test(id) || !/^[A-Z_]{3,40}$/.test(to)) return { error: t("adm.err.BAD_PARAM") };
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("vthrive_practical_task_transition", { p_task_id: id, p_to_state: to, p_reason: String(f.get("note") ?? "").trim().slice(0, 1000) || null });
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/nhiem-vu");
  return { ok: t("desk.saved") };
}
