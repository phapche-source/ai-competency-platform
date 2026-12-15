"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";

const FORM_ROLES = ["EXAM_OPS", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER", "CHIEF_RATER", "EXAM_BOARD", "BLUEPRINT_OWNER", "TECH_LEAD"];
const UUID = /^[0-9a-f-]{36}$/i;

const CODES = ["NO_ROLE", "INVALID_TRANSITION", "FORM_NOT_ASSEMBLED", "CONTENT_EQUIVALENCE_FAIL", "SELF_APPROVAL_DENY", "ALREADY_APPROVED", "FORM_NOT_FOUND", "NOT_AUTHORIZED"];
async function msg(e: string) {
  const { t } = await getT();
  return CODES.includes(e) ? t(`adm.err.${e}` as MessageKey) : e;
}

type R = { ok?: boolean; error?: string; [k: string]: unknown };

export async function assembleAction(blueprintId: string, blueprintCode: string, formLetter: string) {
  await requireRole(FORM_ROLES);
  if (!UUID.test(blueprintId) || !/^[A-Z]$/.test(formLetter)) return { error: (await getT()).t("adm.err.BAD_PARAM") };
  const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const formCode = `${blueprintCode}-${formLetter}-${stamp}-${randomBytes(2).toString("hex")}`;
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("vthrive_assemble_form_v2", {
    p_blueprint_id: blueprintId, p_form_code: formCode, p_seed: randomBytes(8).toString("hex"), p_run_code: `RUN-${formCode}`,
  });
  if (error) return { error: error.message };
  const r = data as R;
  if (r?.ok === false) return { error: await msg(String(r.error)) };
  revalidatePath("/quan-tri/de-thi");
  return { ok: true, result: r };
}

export async function formStepAction(formId: string, step: "submit" | "approve" | "reject" | "seal", comment?: string) {
  const user = await requireRole(FORM_ROLES);
  if (!UUID.test(formId)) return { error: (await getT()).t("adm.err.BAD_PARAM") };
  const supabase = await createUserClient();
  const call =
    step === "submit" ? supabase.rpc("vthrive_exam_form_submit_review", { p_form_id: formId })
    : step === "seal" ? supabase.rpc("seal_exam_form", { p_form_id: formId, p_sealed_by: user.id })
    : supabase.rpc("vthrive_exam_form_approve", { p_form_id: formId, p_decision: step === "approve" ? "approved" : "rejected", p_comment: comment ?? null });
  const { data, error } = await call;
  if (error) return { error: await msg(error.message.replace(/^.*?(NOT_AUTHORIZED)/, "$1")) };
  const r = data as R;
  if (r?.ok === false) return { error: await msg(String(r.error)) };
  revalidatePath("/quan-tri/de-thi");
  return { ok: true };
}
