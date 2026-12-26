"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { field, rpcAction } from "@/lib/rpc-action";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { SECURITY_ADMIN, SECURITY_VIEW } from "./shared";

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

const BASE = "/quan-tri/bao-mat";

export async function grantRoleAction(form: FormData) {
  const [scope, scopeId] = String(form.get("scope") ?? "GLOBAL").split("|");
  return rpcAction(SECURITY_ADMIN, BASE, "app_role_grant", { p_email: field(form, "email"), p_role: field(form, "role"), p_scope: scope, p_scope_id: scopeId ?? null, p_until: field(form, "until", 10), p_reason: field(form, "reason") });
}

export async function revokeRoleAction(form: FormData) {
  return rpcAction(SECURITY_ADMIN, BASE, "app_role_revoke", { p_id: field(form, "id"), p_reason: field(form, "reason") });
}

export async function departureAction(form: FormData) {
  const at = field(form, "left_at", 16);
  return rpcAction(SECURITY_ADMIN, BASE, "app_staff_departure", { p_user_id: field(form, "id"), p_left_at: at && `${at}:00+07:00`, p_reason: field(form, "reason") });
}

export async function sodAction(form: FormData) {
  return rpcAction(["PRODUCT_OWNER"], BASE, "app_sod_set", { p_a: field(form, "a"), p_b: field(form, "b"), p_level: field(form, "level"), p_note: field(form, "note", 300) });
}

export async function pageDenyAction(path: string, role: string, denied: boolean) {
  return rpcAction(["PRODUCT_OWNER"], BASE, "app_page_deny_set", { p_path: path, p_role: role, p_denied: denied });
}

const REVIEWERS = ["PRODUCT_OWNER", "TECH_LEAD", "DPO"];

export async function startReviewAction(form: FormData) {
  return rpcAction(REVIEWERS, BASE, "app_access_review_start", { p_name: field(form, "name", 200), p_due: field(form, "due", 10) });
}

export async function decideReviewAction(form: FormData) {
  return rpcAction(REVIEWERS, BASE, "app_access_review_decide", { p_item: field(form, "id"), p_decision: field(form, "decision"), p_note: field(form, "note") });
}

export async function closeReviewAction(form: FormData) {
  return rpcAction(REVIEWERS, BASE, "app_access_review_close", { p_id: field(form, "id"), p_note: field(form, "note", 1000) });
}

const local = (form: FormData, name: string) => { const v = field(form, name, 16); return v && `${v}:00+07:00`; };

/** Any staff member can report an incident; only the security roles can read the register. */
export async function reportIncidentAction(form: FormData) {
  const n = Number(field(form, "affected", 9) ?? NaN);
  return rpcAction(STAFF_ROLES, BASE, "app_incident_create", {
    p_kind: field(form, "kind"), p_severity: field(form, "severity"), p_title: field(form, "title", 200), p_detail: field(form, "detail", 4000),
    p_personal: form.get("personal") === "on", p_affected: Number.isInteger(n) ? n : null, p_detected: local(form, "detected") ?? new Date().toISOString(),
  });
}

export async function incidentStepAction(form: FormData) {
  return rpcAction(SECURITY_VIEW, BASE, "app_incident_step", { p_id: field(form, "id"), p_step: field(form, "step"), p_text: field(form, "text", 2000) });
}

export async function recordDrillAction(form: FormData): Promise<ActionResult> {
  const parse = (name: string) => { try { return JSON.parse(String(form.get(name) ?? "")) as unknown; } catch { return null; } };
  return rpcAction(SECURITY_ADMIN, BASE, "app_recovery_record", {
    p_backup_ref: field(form, "ref", 200), p_backup_at: local(form, "backup_at"), p_started: local(form, "started"), p_done: local(form, "done"),
    p_source: parse("source"), p_restored: parse("restored"), p_notes: field(form, "notes", 2000),
  });
}

export async function verifyDrillAction(form: FormData) {
  return rpcAction(SECURITY_VIEW, BASE, "app_recovery_verify", { p_id: field(form, "id") });
}

export async function saveSecretAction(form: FormData) {
  return rpcAction(SECURITY_ADMIN, BASE, "app_secret_save", {
    p_id: field(form, "id"), p_name: field(form, "name", 120), p_location: field(form, "location", 200), p_purpose: field(form, "purpose"),
    p_days: Number(field(form, "days", 4)) || null, p_how: field(form, "how", 1000), p_in_use: form.get("in_use") === "on",
  });
}

export async function rotatedSecretAction(form: FormData) {
  return rpcAction(SECURITY_ADMIN, BASE, "app_secret_rotated", { p_id: field(form, "id"), p_reason: field(form, "reason") });
}
