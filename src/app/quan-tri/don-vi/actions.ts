"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { confirmBatch, previewBatch } from "@/lib/partner/register";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { PARTNER_ROLES, type Confirmed, type Preview } from "./shared";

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
  const org = String(form.get("org") ?? "");
  if (!UUID.test(org)) return { error: (await getT()).t("ops.badInput") };
  return previewBatch(form, org);
}

export async function confirmAction(batchId: string): Promise<{ error?: string; done?: Confirmed }> {
  await requireRole(PARTNER_ROLES);
  return confirmBatch(batchId, "/quan-tri/don-vi");
}
