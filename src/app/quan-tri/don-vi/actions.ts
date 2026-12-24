"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { parseRoster } from "@/lib/partner/roster-xlsx";
import { createUserClient } from "@/lib/supabase/server";
import { MAX_ROSTER, PARTNER_ROLES, PROGRAM, type Confirmed, type Preview } from "./shared";

const UUID = /^[0-9a-f-]{36}$/i;
const MAX_BYTES = 5 * 1024 * 1024;

export async function saveOrgAction(_prev: { error?: string; ok?: string } | undefined, form: FormData) {
  await requireRole(PARTNER_ROLES);
  const { t } = await getT();
  const field = (k: string) => String(form.get(k) ?? "").trim().slice(0, 200);
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("aivac_admin_partner_org_save", {
    p_payload: { code: field("code"), name: field("name"), contact_email: field("email"), contact_phone: field("phone") },
  });
  if (error) return { error: error.message };
  revalidatePath("/quan-tri/don-vi");
  return { ok: t("ops.orgSaved") };
}

export async function previewAction(form: FormData): Promise<{ error?: string; preview?: Preview }> {
  await requireRole(PARTNER_ROLES);
  const { t } = await getT();
  const [org, slot, framework] = ["org", "slot", "framework"].map((k) => String(form.get(k) ?? ""));
  const file = form.get("file");
  if (!UUID.test(org) || !UUID.test(slot) || !PROGRAM[framework] || !(file instanceof File) || !file.size) return { error: t("ops.badInput") };
  if (file.size > MAX_BYTES) return { error: t("ops.badFile") };
  const parsed = await file.arrayBuffer().then(parseRoster).catch(() => null);
  if (!parsed) return { error: t("ops.badFile") };
  if (parsed.missing.length) return { error: t("ops.missingCols", { list: parsed.missing.join(", ") }) };
  if (!parsed.rows.length) return { error: t("ops.noRows") };
  if (parsed.rows.length > MAX_ROSTER) return { error: t("ops.tooMany", { n: MAX_ROSTER }) };

  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("aivac_partner_batch_preview", {
    p_payload: { org_id: org, session_id: slot, framework_code: framework, program_code: PROGRAM[framework], file_name: file.name.slice(0, 200), idempotency_key: randomUUID(), rows: parsed.rows },
  });
  if (error) return { error: error.message };
  return { preview: data as Preview };
}

export async function confirmAction(batchId: string): Promise<{ error?: string; done?: Confirmed }> {
  await requireRole(PARTNER_ROLES);
  if (!UUID.test(batchId)) return { error: (await getT()).t("adm.err.BAD_PARAM") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("aivac_partner_batch_confirm", { p_batch_id: batchId });
  if (error) return { error: error.message };
  revalidatePath("/quan-tri/don-vi");
  return { done: data as Confirmed };
}
