"use server";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { noteDevice } from "@/lib/mfa";
import { safeNext } from "@/lib/origin";
import { createUserClient } from "@/lib/supabase/server";

type State = { error?: string } | undefined;

export async function verifyCodeAction(_prev: State, form: FormData): Promise<State> {
  const { t } = await getT();
  const next = safeNext(form.get("next")) || "/";
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { error: t("mfa.badCode") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) return { error: t("mfa.tryAgain") };
  // People may add a second phone; the code belongs to one of them.
  let limited = false;
  for (const f of data.totp) {
    const r = await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code });
    if (!r.error) {
      await noteDevice(supabase);
      redirect(next);
    }
    if (r.error.status === 429) limited = true;
  }
  return { error: t(limited ? "mfa.tooMany" : "mfa.badCode") };
}

/** Lost phone: a recovery code removes the old authenticator, and a new one is set up next. */
export async function recoverAction(_prev: State, form: FormData): Promise<State> {
  const { t } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_mfa_recovery_use", { p_code: String(form.get("recovery") ?? "").slice(0, 40) });
  if (error) return { error: t("mfa.tryAgain") };
  const r = data as { ok: boolean; error?: string };
  if (!r.ok) return { error: t(r.error === "TOO_MANY" ? "mfa.tooMany" : "mfa.badRecovery") };
  await supabase.auth.refreshSession();
  redirect("/tai-khoan/bao-mat?khoiphuc=1");
}
