"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { readLearners } from "@/lib/integration/learners";
import { field, rpcAction } from "@/lib/rpc-action";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { API_ADMIN, LEARNER_ROLES, type SyncResult } from "./shared";

const BASE = "/quan-tri/tich-hop";

/** For actions whose answer holds a secret that is shown once. */
async function once(fn: string, args: Record<string, unknown>, pick: string, label: "ig.keyOnce" | "ig.secretOnce"): Promise<ActionResult> {
  await requireRole(API_ADMIN);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { error: rpcError(t, error) };
  revalidatePath(BASE, "layout");
  const value = (data as Record<string, string | null>)[pick];
  return { ok: value ? t(label, { value }) : t("sx.saved") };
}

export async function newKeyAction(form: FormData) {
  return once("app_api_key_new", { p_org: field(form, "org"), p_label: field(form, "label", 100), p_scopes: form.getAll("scope").map(String), p_rate: Number(field(form, "rate", 4)) || 60, p_days: Number(field(form, "days", 4)) || null }, "key", "ig.keyOnce");
}

export async function revokeKeyAction(form: FormData) {
  return rpcAction(API_ADMIN, BASE, "aivac_interop_partner_api_key_revoke", { p_key_id: field(form, "id") });
}

export async function saveHookAction(form: FormData) {
  return once("app_webhook_save", { p_id: field(form, "id"), p_org: field(form, "org"), p_url: field(form, "url"), p_events: form.getAll("event").map(String), p_active: form.get("active") === "on", p_note: field(form, "note", 200) }, "secret", "ig.secretOnce");
}

export async function newSecretAction(form: FormData) {
  return once("app_webhook_new_secret", { p_id: field(form, "id") }, "secret", "ig.secretOnce");
}

export async function testHookAction(form: FormData) {
  return rpcAction(API_ADMIN, BASE, "app_webhook_test", { p_id: field(form, "id") });
}

export async function retryAction(form: FormData) {
  return rpcAction(API_ADMIN, BASE, "app_outbox_retry", { p_id: field(form, "id") });
}

export async function saveXapiAction(form: FormData) {
  return rpcAction(API_ADMIN, BASE, "app_xapi_save", { p_endpoint: field(form, "endpoint"), p_on: form.get("on") === "on" });
}

/** Checks or saves a learner list. Nothing is written on a check. */
export async function syncLearnersAction(form: FormData, save: boolean): Promise<{ error?: string; result?: SyncResult }> {
  await requireRole(LEARNER_ROLES);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const org = String(form.get("org") ?? "");
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!UUID.test(org) || !files.length) return { error: t("ig.syncPick") };
  if (files.reduce((n, f) => n + f.size, 0) > 8 * 1024 * 1024) return { error: t("adm.impErrSize") };
  const read = readLearners(await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() }))));
  if (!read) return { error: t("ig.syncUnknown") };
  const { data, error } = await supabase.rpc("app_learner_sync", { p_org: org, p_rows: read.rows, p_source: read.source, p_full: form.get("full") === "on", p_dry: !save });
  if (error) return { error: rpcError(t, error) };
  if (save) revalidatePath(`${BASE}/hoc-vien`);
  return { result: data as SyncResult };
}
