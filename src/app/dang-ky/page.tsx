"use client";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { useT } from "@/i18n/client";
import { signUp } from "./actions";

export default function SignUpPage() {
  const { t } = useT();
  const [state, action, pending] = useActionState(signUp, undefined);
  const next = useSearchParams().get("next") ?? "";
  if (state?.ok)
    return (
      <div className="card mx-auto max-w-sm space-y-3">
        <h1 className="text-xl font-semibold">{t("auth.checkEmail")}</h1>
        <p className="text-sm text-slate-600">{t("auth.checkEmailText")}</p>
        <a href={`/dang-nhap${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="btn w-full justify-center">{t("auth.toLogin")}</a>
      </div>
    );
  return (
    <form action={action} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">{t("auth.signupTitle")}</h1>
      <p className="text-sm text-slate-500">{t("auth.signupNote")}</p>
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm">{t("auth.fullName")}<input name="name" required className="input mt-1" /></label>
      <label className="block text-sm">{t("auth.email")}<input name="email" type="email" required className="input mt-1" /></label>
      <label className="block text-sm">{t("auth.passwordHint")}<input name="password" type="password" minLength={8} required className="input mt-1" /></label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full justify-center" disabled={pending}>{pending ? t("auth.signingUp") : t("auth.signup")}</button>
      <p className="text-center text-sm text-slate-500">{t("auth.haveAccount")} <a href={`/dang-nhap${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-[var(--brand)] underline">{t("auth.login")}</a></p>
    </form>
  );
}
