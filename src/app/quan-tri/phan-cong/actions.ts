"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RATER_TYPES = ["SINGLE", "DOUBLE", "BLIND", "ADJUDICATOR", "MODERATOR", "EXAMINER", "PANEL"];
const MANAGERS = ["PRODUCT_OWNER", "CHIEF_RATER"];
const ASSIGNERS = ["PRODUCT_OWNER", "CHIEF_RATER", "EXAM_OPS"];

async function rpc(fn: string, args: Record<string, unknown>) {
  const { t } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const m = error.message;
    return {
      error: /does not exist|could not find/i.test(m) ? t("rp.notReady")
        : m.includes("USER_NOT_FOUND") ? t("rp.errUser")
        : /NO_ROLE|42501|permission/i.test(m) ? t("rp.errRole")
        : m.includes("CONFLICT_OF_INTEREST") ? t("rp.errConflict")
        : m.includes("RATER_IS_CANDIDATE") ? t("rp.errSelf")
        : m.includes("ALREADY_ASSIGNED_OTHER_PASS") ? t("rp.errOtherPass")
        : m.includes("PASS_ALREADY_COMPLETED") ? t("rp.errCompleted")
        : m.includes("RATER_NOT_ACTIVE") ? t("rp.errInactive")
        : m.includes("NO_RUBRIC") ? t("rp.errRubric") : rpcError(t, error),
    };
  }
  revalidatePath("/quan-tri/phan-cong");
  return { ok: true as const, data };
}

export async function registerRaterAction(email: string, type: string) {
  await requireRole(MANAGERS);
  const { t } = await getT();
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200 || !RATER_TYPES.includes(type)) return { error: t("rp.errInput") };
  return rpc("app_rater_register", { p_email: e, p_rater_type: type });
}

export async function setRaterActiveAction(raterId: string, active: boolean) {
  await requireRole(MANAGERS);
  if (!UUID.test(raterId)) return { error: "bad id" };
  return rpc("app_rater_set_active", { p_rater_id: raterId, p_active: active });
}

export async function assignPendingAction() {
  await requireRole(ASSIGNERS);
  return rpc("app_assign_pending", {});
}

export async function assignOneAction(evidenceId: string, raterId: string, pass: number) {
  await requireRole(ASSIGNERS);
  if (!UUID.test(evidenceId) || !UUID.test(raterId) || ![1, 2, 3].includes(pass)) return { error: "bad input" };
  return rpc("app_assign_rater", { p_evidence_record_id: evidenceId, p_rater_id: raterId, p_pass_number: pass });
}
