"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import type { ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

async function call(fn: string, args: Record<string, unknown>, ok: MessageKey): Promise<ActionResult> {
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { error } = await supabase.rpc(fn, args);
  if (error) {
    const key = `cs.e.${error.message.match(/[A-Z]+(?:_[A-Z]+)+/)?.[0]}` as MessageKey;
    const text = t(key);
    return { error: text === key ? t("common.error") : text };
  }
  revalidatePath("/ho-so");
  return { ok: t(ok) };
}

export async function setConsentAction(form: FormData) {
  const granted = form.get("granted") === "1";
  return call("app_consent_set", { p_type: String(form.get("type")), p_granted: granted }, granted ? "cs.agreedOk" : "cs.withdrawnOk");
}

export async function dataRequestAction(form: FormData) {
  return call("app_data_request_create", { p_kind: String(form.get("kind")), p_detail: String(form.get("detail") ?? "").slice(0, 2000) }, "cs.sent");
}
