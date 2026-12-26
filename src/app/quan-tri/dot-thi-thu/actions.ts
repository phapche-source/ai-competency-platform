"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { callRpc, orNull, text } from "@/lib/admin-rpc";
import { getT } from "@/i18n/server";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

const ROLES = ["EXAM_OPS", "PRODUCT_OWNER"];
const PATH = "/quan-tri/dot-thi-thu";

export async function saveRoundRulesAction(f: FormData): Promise<ActionResult> {
  await requireRole(ROLES);
  const mode = text(f, "ai_mode");
  return callRpc("app_round_settings_save", { p_round: text(f, "round"), p_payload: {
    ai_tools: mode === "none" ? [] : mode === "list" ? text(f, "ai_tools").split("\n").map((x) => x.trim()).filter(Boolean) : null, resources: text(f, "resources"), instructions: text(f, "instructions"),
  } }, PATH);
}
export async function addRoundStaffAction(f: FormData): Promise<ActionResult> {
  await requireRole(ROLES);
  return callRpc("app_staff_assign", { p_slot: null, p_round: text(f, "round"), p_user: orNull(f, "user"), p_duty: text(f, "duty"), p_room: null }, PATH);
}
export async function removeRoundStaffAction(f: FormData): Promise<ActionResult> {
  await requireRole(ROLES);
  return callRpc("app_staff_unassign", { p_id: text(f, "id") }, PATH);
}

export async function saveRoundAction(f: FormData): Promise<ActionResult> {
  await requireRole(["EXAM_OPS", "PRODUCT_OWNER"]);
  const { t } = await getT();
  const time = (k: string) => (text(f, k) ? `${text(f, k)}:00+07:00` : "");
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("app_trial_round_save", {
    p_payload: {
      id: text(f, "id"), code: text(f, "code"), title: text(f, "title"), populations: f.getAll("populations").map(String), opens_at: time("opens_at"), closes_at: time("closes_at"),
      access_code: text(f, "access_code"), max_attempts: text(f, "max_attempts"), guardian_mode: text(f, "guardian_mode"),
      require_profile: f.get("require_profile") === "on", is_active: f.get("is_active") === "on",
    },
  });
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/dot-thi-thu");
  return { ok: t("desk.saved") };
}
