"use server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { friendlyDetail, getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { createUserClient } from "@/lib/supabase/server";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX = 5 * 1024 * 1024;
const ERR = ["CONSENT_REQUIRED", "BAD_NATIONAL_ID", "FULL_NAME_REQUIRED", "BAD_PATH", "NOT_AUTHENTICATED"];

type State = { error?: string; ok?: boolean } | undefined;

export async function saveProfileAction(_prev: State, form: FormData): Promise<State> {
  const { t } = await getT();
  const err = (code: string, msg = "") => ({ error: t(`profile.errors.${code}` as MessageKey, { msg }) });
  const user = await getSessionUser();
  if (!user) return err("NOT_AUTHENTICATED");

  const supabase = await createUserClient();
  const paths: Record<string, string | null> = { portrait: null, cccd_front: null, cccd_back: null };
  for (const key of Object.keys(paths)) {
    const f = form.get(key);
    if (!(f instanceof File) || f.size === 0) continue;
    if (!TYPES.has(f.type) || f.size > MAX) return err("BAD_FILE");
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/${key}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("candidate-documents").upload(path, f, { contentType: f.type, upsert: false });
    if (error) return /Bucket not found|row-level security/i.test(error.message) ? err("NOT_READY") : err("OTHER", await friendlyDetail(error.message));
    paths[key] = path;
  }

  const idNumber = String(form.get("national_id") ?? "").replace(/\D/g, "");
  const { error } = await supabase.rpc("app_register_candidate", {
    p_full_name: String(form.get("full_name") ?? "").trim().slice(0, 120),
    p_date_of_birth: String(form.get("dob") ?? "") || null,
    p_national_id_number: idNumber || null,
    p_cccd_front_path: paths.cccd_front,
    p_cccd_back_path: paths.cccd_back,
    p_portrait_path: paths.portrait,
    p_consents: {
      BIOMETRIC_PROCESSING: form.get("c_bio") === "on",
      ID_DOCUMENT: form.get("c_id") === "on",
      PROCTORING_RECORDING: form.get("c_rec") === "on",
    },
  });
  if (error) {
    if (/does not exist|could not find the function/i.test(error.message)) return err("NOT_READY");
    const code = ERR.find((c) => error.message.includes(c));
    return code ? err(code) : err("OTHER", await friendlyDetail(error.message));
  }
  revalidatePath("/ho-so");
  return { ok: true };
}
