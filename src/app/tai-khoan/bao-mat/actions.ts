"use server";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { noteDevice } from "@/lib/mfa";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

const PAGE = "/tai-khoan/bao-mat";

export async function beginSetupAction(): Promise<{ error?: string; id?: string; qr?: string; secret?: string }> {
  const [{ t }, user] = await Promise.all([getT(), getSessionUser()]);
  if (!user) return { error: t("mfa.tryAgain") };
  const supabase = await createUserClient();
  // Drop half-finished attempts, so opening this twice never blocks the next one.
  const { data: list } = await supabase.auth.mfa.listFactors();
  for (const f of list?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp", issuer: "AIVAC", friendlyName: `${new Date().toISOString().slice(0, 16).replace("T", " ")} ${Math.random().toString(36).slice(2, 6)}`,
  });
  if (error) {
    console.error("[mfa] enroll:", error.message);
    return { error: t("mfa.tryAgain") };
  }
  return { id: data.id, secret: data.totp.secret, qr: await QRCode.toDataURL(data.totp.uri, { margin: 1, width: 240 }) };
}

/** Turns the authenticator on and hands over fresh recovery codes, shown once. */
export async function finishSetupAction(factorId: string, code: string): Promise<{ error?: string; codes?: string[] }> {
  const { t } = await getT();
  const digits = code.replace(/\D/g, "");
  if (!UUID.test(factorId) || digits.length !== 6) return { error: t("mfa.badCode") };
  const supabase = await createUserClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: digits });
  if (error) return { error: t(error.status === 429 ? "mfa.tooMany" : "mfa.badCode") };
  await noteDevice(supabase);
  return newCodes();
}

async function newCodes(): Promise<{ error?: string; codes?: string[] }> {
  const { t } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_mfa_recovery_generate");
  if (error) return { error: t("mfa.codesFailed") };
  return { codes: data as string[] };
}

export async function newCodesAction() {
  return newCodes();
}

export async function removeFactorAction(factorId: string): Promise<{ error?: string }> {
  const { t } = await getT();
  if (!UUID.test(factorId)) return { error: t("mfa.tryAgain") };
  const supabase = await createUserClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) return { error: t("mfa.tryAgain") };
  await supabase.auth.refreshSession();
  revalidatePath(PAGE);
  return {};
}

/** Signs one other device out, or all of them when no id is given. */
export async function revokeSessionAction(id: string | null): Promise<{ error?: string }> {
  const { t } = await getT();
  if (id && !UUID.test(id)) return { error: t("mfa.tryAgain") };
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("app_session_revoke", { p_session_id: id });
  if (error) return { error: t("mfa.tryAgain") };
  revalidatePath(PAGE);
  return {};
}
