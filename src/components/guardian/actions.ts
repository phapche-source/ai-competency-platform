"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

async function fail(error: { message: string; details?: string | null }): Promise<ActionResult> {
  const { t } = await getT();
  const key = `gc.e.${error.message.match(/[A-Z]+(?:_[A-Z]+)+/)?.[0]}` as MessageKey;
  const text = t(key, { msg: error.details ?? "" });
  return { error: text === key ? t("common.error") : text };
}

export async function submitGuardianAction(form: FormData): Promise<ActionResult> {
  if (!(await getSessionUser())) return fail({ message: "NOT_AUTHORIZED" });
  const org = String(form.get("org") ?? "");
  const ids = form.getAll("pupil").map(String).filter((x) => UUID.test(x));
  if (!UUID.test(org)) return fail({ message: "ORG_REQUIRED" });
  if (!ids.length) return fail({ message: "NOTHING_SELECTED" });
  const supabase = await createUserClient();
  const file = form.get("file");
  let path: string | null = null;
  if (file instanceof File && file.size > 0) {
    if (!EXT[file.type] || file.size > 10 * 1024 * 1024) return fail({ message: "BAD_FILE" });
    path = `${org}/${randomUUID()}.${EXT[file.type]}`;
    const up = await supabase.storage.from("guardian-consents").upload(path, file, { contentType: file.type });
    if (up.error) return fail({ message: "BAD_FILE" });
  }
  const items = ids.map((id) => ({ id, guardian_name: form.get(`name_${id}`), relation: form.get(`rel_${id}`), phone: form.get(`tel_${id}`), student_agrees: form.get(`yes_${id}`) === "on" }));
  const { data, error } = await supabase.rpc("app_guardian_submit", { p_org: org, p_items: items, p_paper_ref: String(form.get("paper") ?? "").slice(0, 200) || null, p_file_path: path });
  if (error) return fail(error);
  revalidatePath("/doi-tac/dong-y"); revalidatePath("/quan-tri/don-vi/dong-y");
  return { ok: (await getT()).t("gc.saved", { n: Number(data) }) };
}

export async function revokeGuardianAction(form: FormData): Promise<ActionResult> {
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("app_guardian_revoke", { p_booking_id: String(form.get("id")), p_reason: String(form.get("reason") ?? "") });
  if (error) return fail(error);
  revalidatePath("/doi-tac/dong-y"); revalidatePath("/quan-tri/don-vi/dong-y");
  return { ok: (await getT()).t("gc.revoked") };
}
