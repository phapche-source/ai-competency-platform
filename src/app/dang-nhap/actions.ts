"use server";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { needsSecondStep, noteDevice, noteFailedSignIn } from "@/lib/mfa";
import { requestOrigin, safeNext } from "@/lib/origin";

type State = { error?: string; email?: string; unconfirmed?: boolean } | undefined;

export async function signIn(_prev: State, form: FormData): Promise<State> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = safeNext(form.get("next")) || "/";
  const { t } = await getT();
  const supabase = await createUserClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/not confirmed/i.test(error.message)) return { error: t("acct.notConfirmed"), email, unconfirmed: true };
    await noteFailedSignIn(email);
    return { error: t("auth.badLogin"), email };
  }
  await noteDevice(supabase);
  if (await needsSecondStep(supabase)) redirect(`/xac-thuc-2-lop?next=${encodeURIComponent(next)}`);
  redirect(next);
}

export async function signOut() {
  const supabase = await createUserClient();
  await supabase.auth.signOut();
  redirect("/");
}

/** Sends the "đặt lại mật khẩu" email. Always answers the same way, so it doesn't reveal which emails have accounts. */
export async function requestPasswordReset(_prev: { sent?: boolean; error?: string } | undefined, form: FormData) {
  const { t } = await getT();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: t("auth.errEmail") };
  const origin = await requestOrigin();
  const supabase = await createUserClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/dat-lai-mat-khau` });
  if (error && /rate limit|too many|seconds/i.test(error.message)) return { error: t("acct.rateLimited") };
  return { sent: true };
}

export async function setNewPassword(_prev: { error?: string } | undefined, form: FormData) {
  const { t } = await getT();
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: t("auth.errPassword") };
  if (password !== String(form.get("password2") ?? "")) return { error: t("acct.mismatch") };
  const supabase = await createUserClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: t("acct.linkExpired") };
  // An account with two-step sign-in changes its password only after the code, even from the email link.
  if (await needsSecondStep(supabase)) redirect("/xac-thuc-2-lop?next=/dat-lai-mat-khau");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: t("auth.errOther", { msg: error.message }) };
  redirect("/dang-ky-thi?pw=1");
}
