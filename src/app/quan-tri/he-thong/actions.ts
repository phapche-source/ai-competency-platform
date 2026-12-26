"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { LIFECYCLE_KINDS, type LifecycleKind } from "@/lib/email/lifecycle-emails";
import { sample } from "@/lib/email/lifecycle-samples";
import { isJob, missingFor, runJob } from "@/lib/jobs/registry";
import { field, rpcAction } from "@/lib/rpc-action";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { CENTER_EDITORS, CHECK_ROLES, EMAIL_ROLES, REF_ROLES, SYSTEM_ROLES } from "./shared";

const BASE = "/quan-tri/he-thong";

export async function saveModuleAction(form: FormData) {
  const back = field(form, "back_at", 16);
  return rpcAction(SYSTEM_ROLES, BASE, "app_module_save", {
    p_key: field(form, "key", 40), p_name_vi: field(form, "name_vi", 100), p_name_en: field(form, "name_en", 100), p_path: field(form, "path", 200), p_status: field(form, "status"),
    p_vi: field(form, "message_vi", 300), p_en: field(form, "message_en", 300), p_back_at: back && `${back}:00+07:00`,
  });
}

export async function setFeatureAction(form: FormData) {
  return rpcAction(SYSTEM_ROLES, BASE, "app_feature_set", { p_key: field(form, "key"), p_on: form.get("on") === "1" });
}

export async function saveRefAction(form: FormData) {
  return rpcAction(REF_ROLES, BASE, "app_ref_item_save", { p_list: field(form, "list"), p_code: field(form, "code", 40), p_vi: field(form, "vi", 200), p_en: field(form, "en", 200), p_sort: Number(field(form, "sort", 5)) || 100, p_active: form.get("active") === "on" });
}

export async function newListAction(form: FormData) {
  return rpcAction(SYSTEM_ROLES, BASE, "app_ref_list_new", { p_code: field(form, "code", 40), p_vi: field(form, "vi", 200), p_en: field(form, "en", 200) });
}

export async function saveCenterAction(form: FormData) {
  return rpcAction(CENTER_EDITORS, BASE, "app_center_save", {
    p_id: field(form, "id"), p_code: field(form, "code", 20), p_name: field(form, "name", 200), p_city: field(form, "city", 100), p_address: field(form, "address", 300),
    p_email: field(form, "email", 200), p_phone: field(form, "phone", 30), p_manager: field(form, "manager", 120), p_active: form.get("active") === "on",
  });
}

export async function runJobAction(form: FormData): Promise<ActionResult> {
  const me = await requireRole(SYSTEM_ROLES);
  const { t } = await getT();
  const key = String(form.get("job") ?? "");
  if (!isJob(key)) return { error: t("adm.err.BAD_PARAM") };
  const missing = missingFor(key);
  if (missing.length) return { error: t("sy.jbMissing", { names: missing.join(", ") }) };
  const r = await runJob(key, me.id);
  revalidatePath(`${BASE}/viec-nen`);
  if (r.skipped) return { error: t("sy.jbBusy") };
  return r.ok ? { ok: t("sy.jbRan", { note: r.note ?? t("sy.jbNothing") }) } : { error: t("sy.jbFailed", { note: r.note ?? "" }) };
}

const copyOf = (form: FormData) => ({
  kind: String(form.get("kind") ?? ""), locale: form.get("locale") === "en" ? "en" as const : "vi" as const,
  subject: field(form, "subject", 200), lead: field(form, "lead", 2000), notes: String(form.get("notes") ?? "").split("\n").map((x) => x.trim()).filter(Boolean), button: field(form, "button", 80),
});

export async function saveCopyAction(form: FormData) {
  const c = copyOf(form);
  return rpcAction(EMAIL_ROLES, BASE, "app_email_copy_save", { p_kind: c.kind, p_locale: c.locale, p_subject: c.subject, p_lead: c.lead, p_notes: c.notes, p_button: c.button, p_active: form.get("active") === "on" });
}

/** The email as it would look, with made-up data. Nothing is saved or sent. */
export async function previewCopyAction(form: FormData): Promise<{ subject: string; html: string } | null> {
  await requireRole(EMAIL_ROLES);
  const c = copyOf(form);
  if (!LIFECYCLE_KINDS.includes(c.kind as LifecycleKind)) return null;
  const { subject, html } = sample(c.kind as LifecycleKind, c.locale, form.get("active") === "on" ? [{ ...c, notes: c.notes.length ? c.notes : null }] : undefined);
  return { subject, html };
}

export async function setEmailAction(form: FormData) {
  return rpcAction(EMAIL_ROLES, BASE, "app_email_set_enabled", { p_kind: field(form, "kind"), p_enabled: form.get("on") === "1" });
}

export async function runChecksAction(): Promise<ActionResult> {
  await requireRole(CHECK_ROLES);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_architecture_check", { p_run: true });
  if (error) return { error: rpcError(t, error) };
  revalidatePath(`${BASE}/kiem-tra`);
  return { ok: t("sy.ckDone", { n: (data as { passed: number }).passed }) };
}

export async function saveGapAction(form: FormData) {
  const names = ["id", "requirement_code", "requirement_title", "requirement_detail", "v12_section", "module_or_table", "screen_path", "status", "evidence_ref", "notes"];
  return rpcAction(CHECK_ROLES, BASE, "vthrive_requirement_gap_upsert", { p_payload: Object.fromEntries(names.map((n) => [n, field(form, n, 1000)]).filter(([, v]) => v !== null)) });
}
