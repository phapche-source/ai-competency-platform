"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { SECURITY_ADMIN } from "./shared";

export async function setMfaDateAction(form: FormData): Promise<ActionResult> {
  await requireRole(["PRODUCT_OWNER"]);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const day = String(form.get("from") ?? "");
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: t("adm.err.BAD_PARAM") };
  const { error } = await supabase.rpc("app_mfa_set_required", { p_from: day ? `${day}T00:00:00+07:00` : null });
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/bao-mat");
  return { ok: t("sx.saved") };
}

export async function resetMfaAction(form: FormData): Promise<ActionResult> {
  await requireRole(SECURITY_ADMIN);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { error: t("adm.err.BAD_PARAM") };
  const { error } = await supabase.rpc("app_mfa_admin_reset", { p_user_id: id, p_reason: String(form.get("reason") ?? "").trim().slice(0, 500) });
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/bao-mat");
  return { ok: t("sx.saved") };
}
