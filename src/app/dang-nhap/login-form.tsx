"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { signIn } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <form action={action} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">{t("auth.login")}</h1>
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm">{t("auth.email")}<input name="email" type="email" required className="input mt-1" /></label>
      <label className="block text-sm">{t("auth.password")}<input name="password" type="password" required className="input mt-1" /></label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full justify-center" disabled={pending}>{pending ? t("auth.loggingIn") : t("auth.login")}</button>
      <p className="text-center text-sm text-slate-500">{t("auth.noAccount")} <a href="/dang-ky" className="text-[var(--brand)] underline">{t("auth.signup")}</a></p>
    </form>
  );
}
