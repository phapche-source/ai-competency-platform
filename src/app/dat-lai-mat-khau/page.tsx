"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { setNewPassword } from "@/app/dang-nhap/actions";

export default function Page() {
  const { t } = useT();
  const [state, action, pending] = useActionState(setNewPassword, undefined);
  return (
    <form action={action} className="space-y-5">
      <h1 className="auth-title">{t("acct.newPwTitle")}</h1>
      <label className="auth-label">{t("auth.passwordHint")}<input name="password" type="password" minLength={8} required className="input auth-input" autoComplete="new-password" /></label>
      <label className="auth-label">{t("acct.repeatPw")}<input name="password2" type="password" minLength={8} required className="input auth-input" autoComplete="new-password" /></label>
      {state?.error && <p className="text-sm text-red-600">{state.error} {state.error === t("acct.linkExpired") && <a className="underline" href="/quen-mat-khau">{t("acct.forgot")}</a>}</p>}
      <button className="btn auth-btn" disabled={pending}>{t("acct.savePw")}</button>
    </form>
  );
}
