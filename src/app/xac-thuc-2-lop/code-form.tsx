"use client";
import { useActionState } from "react";
import { signOut } from "@/app/dang-nhap/actions";
import { useT } from "@/i18n/client";
import { recoverAction, verifyCodeAction } from "./actions";

export function CodeForm({ next }: { next: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(verifyCodeAction, undefined);
  const [lost, recover, recovering] = useActionState(recoverAction, undefined);
  return (
    <div className="space-y-6">
      <form action={action} className="space-y-5">
        <h1 className="auth-title">{t("mfa.askTitle")}</h1>
        <p className="text-sm text-slate-600">{t("mfa.askLead")}</p>
        <input type="hidden" name="next" value={next} />
        <label className="auth-label">{t("mfa.code")}
          <input name="code" required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="input auth-input text-center font-mono text-2xl tracking-[0.4em]" />
        </label>
        {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        <button className="btn auth-btn" disabled={pending}>{pending ? t("auth.loggingIn") : t("mfa.confirm")}</button>
      </form>
      <details className="rounded-xl border border-slate-200 p-4 text-sm" open={Boolean(lost?.error) || undefined}>
        <summary className="cursor-pointer font-medium text-[var(--navy)]">{t("mfa.lostPhone")}</summary>
        <form action={recover} className="mt-3 space-y-3">
          <p className="text-slate-600">{t("mfa.lostLead")}</p>
          <label className="auth-label">{t("mfa.recoveryCode")}
            <input name="recovery" required autoComplete="off" autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX" className="input auth-input font-mono uppercase" />
          </label>
          {lost?.error && <p role="alert" className="text-red-600">{lost.error}</p>}
          <button className="btn-ghost auth-btn" disabled={recovering}>{t("mfa.useRecovery")}</button>
          <p className="text-xs text-slate-500">{t("mfa.lostAll")}</p>
        </form>
      </details>
      <form action={signOut}><button className="text-sm text-slate-500 underline">{t("nav.logout")}</button></form>
    </div>
  );
}
