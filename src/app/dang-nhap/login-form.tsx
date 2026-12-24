"use client";
import { useActionState, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { resendConfirmation } from "@/app/dang-ky/actions";
import { signIn } from "./actions";

export function LoginForm({ next, email: initialEmail, notice }: { next: string; email: string; notice: string | null }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(signIn, undefined);
  const [email, setEmail] = useState(initialEmail);
  const [resending, start] = useTransition();
  const [resent, setResent] = useState<string | null>(null);
  return (
    <form action={action} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">{t("auth.login")}</h1>
      {notice && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{notice}</p>}
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm">{t("auth.email")}
        <input name="email" type="email" required className="input mt-1" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="flex justify-between">{t("auth.password")}
          <a href={`/quen-mat-khau${email ? `?email=${encodeURIComponent(email)}` : ""}`} className="text-[var(--brand)] underline">{t("acct.forgot")}</a>
        </span>
        <input name="password" type="password" required className="input mt-1" autoComplete="current-password" />
      </label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.unconfirmed && (
        <button type="button" className="btn-ghost w-full justify-center" disabled={resending}
          onClick={() => start(async () => { const r = await resendConfirmation(email); setResent(r.ok ? t("acct.resent") : r.error ?? ""); })}>
          {t("acct.resend")}
        </button>
      )}
      {resent && <p className="text-sm text-slate-600">{resent}</p>}
      <button className="btn w-full justify-center" disabled={pending}>{pending ? t("auth.loggingIn") : t("auth.login")}</button>
      <p className="text-center text-sm text-slate-500">{t("auth.noAccount")} <a href={`/dang-ky${next && next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-[var(--brand)] underline">{t("auth.signup")}</a></p>
    </form>
  );
}
