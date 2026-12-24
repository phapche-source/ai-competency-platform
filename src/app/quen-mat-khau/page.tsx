"use client";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { useT } from "@/i18n/client";
import { requestPasswordReset } from "@/app/dang-nhap/actions";

export default function Page() {
  const { t } = useT();
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  const email = useSearchParams().get("email") ?? "";
  if (state?.sent)
    return (
      <div className="card mx-auto max-w-sm space-y-3">
        <h1 className="text-xl font-semibold">{t("auth.checkEmail")}</h1>
        <p className="text-sm text-slate-600">{t("acct.resetSent")}</p>
        <p className="text-sm text-slate-500">{t("acct.tipSpam")}</p>
        <a href="/dang-nhap" className="btn w-full justify-center">{t("auth.toLogin")}</a>
      </div>
    );
  return (
    <form action={action} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">{t("acct.forgotTitle")}</h1>
      <p className="text-sm text-slate-500">{t("acct.forgotLead")}</p>
      <label className="block text-sm">{t("auth.email")}<input name="email" type="email" required defaultValue={email} className="input mt-1" autoComplete="email" /></label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full justify-center" disabled={pending}>{t("acct.sendReset")}</button>
      <p className="text-center text-sm"><a href="/dang-nhap" className="text-[var(--brand)] underline">{t("auth.toLogin")}</a></p>
    </form>
  );
}
