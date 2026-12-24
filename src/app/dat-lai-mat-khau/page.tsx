"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { setNewPassword } from "@/app/dang-nhap/actions";

export default function Page() {
  const { t } = useT();
  const [state, action, pending] = useActionState(setNewPassword, undefined);
  return (
    <form action={action} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">{t("acct.newPwTitle")}</h1>
      <label className="block text-sm">{t("auth.passwordHint")}<input name="password" type="password" minLength={8} required className="input mt-1" autoComplete="new-password" /></label>
      <label className="block text-sm">{t("acct.repeatPw")}<input name="password2" type="password" minLength={8} required className="input mt-1" autoComplete="new-password" /></label>
      {state?.error && <p className="text-sm text-red-600">{state.error} {state.error === t("acct.linkExpired") && <a className="underline" href="/quen-mat-khau">{t("acct.forgot")}</a>}</p>}
      <button className="btn w-full justify-center" disabled={pending}>{t("acct.savePw")}</button>
    </form>
  );
}
