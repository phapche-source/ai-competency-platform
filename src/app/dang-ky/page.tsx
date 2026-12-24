"use client";
import { useActionState, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useT } from "@/i18n/client";
import { resendConfirmation, signUp } from "./actions";

export default function SignUpPage() {
  const { t } = useT();
  const [state, action, pending] = useActionState(signUp, undefined);
  const next = useSearchParams().get("next") ?? "";
  const q = next ? `?next=${encodeURIComponent(next)}` : "";
  const loginHref = (email?: string) => `/dang-nhap?${new URLSearchParams({ ...(next ? { next } : {}), ...(email ? { email } : {}) })}`;

  if (state?.ok && state.email) return <CheckEmail email={state.email} loginHref={loginHref(state.email)} />;
  return (
    <form action={action} className="card mx-auto max-w-md space-y-4">
      <h1 className="text-xl font-semibold">{t("auth.signupTitle")}</h1>
      <p className="text-sm text-slate-500">{t("acct.signupLead")}</p>
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm">{t("auth.fullName")}<input name="name" required className="input mt-1" autoComplete="name" /></label>
      <label className="block text-sm">{t("auth.email")}<input name="email" type="email" required className="input mt-1" autoComplete="email" defaultValue={state?.email ?? ""} /></label>
      <label className="block text-sm">{t("auth.passwordHint")}<input name="password" type="password" minLength={8} required className="input mt-1" autoComplete="new-password" /></label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="terms" required className="mt-1" />
        <span>{t("acct.termsPre")} <a href="/dieu-khoan" target="_blank" className="text-[var(--brand)] underline">{t("legal.termsTitle")}</a> {t("acct.and")} <a href="/chinh-sach-bao-mat" target="_blank" className="text-[var(--brand)] underline">{t("legal.privacyTitle")}</a>.</span>
      </label>
      {state?.exists && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p>{t("acct.exists", { email: state.email ?? "" })}</p>
          <p className="mt-1 flex flex-wrap gap-3">
            <a className="font-semibold underline" href={loginHref(state.email)}>{t("auth.login")}</a>
            <a className="font-semibold underline" href={`/quen-mat-khau?email=${encodeURIComponent(state.email ?? "")}`}>{t("acct.forgot")}</a>
          </p>
        </div>
      )}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full justify-center" disabled={pending}>{pending ? t("auth.signingUp") : t("auth.signup")}</button>
      <p className="text-center text-sm text-slate-500">{t("auth.haveAccount")} <a href={`/dang-nhap${q}`} className="text-[var(--brand)] underline">{t("auth.login")}</a></p>
    </form>
  );
}

function CheckEmail({ email, loginHref }: { email: string; loginHref: string }) {
  const { t } = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [wait, setWait] = useState(0);
  const resend = () => start(async () => {
    const r = await resendConfirmation(email);
    setMsg(r.ok ? { ok: true, text: t("acct.resent") } : { text: r.error ?? "" });
    if (r.ok) {
      setWait(60);
      const id = setInterval(() => setWait((s) => { if (s <= 1) clearInterval(id); return s - 1; }), 1000);
    }
  });
  return (
    <div className="card mx-auto max-w-md space-y-3">
      <h1 className="text-xl font-semibold">{t("auth.checkEmail")}</h1>
      <p className="text-sm text-slate-600">{t("acct.sentTo", { email })}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
        <li>{t("acct.tipSpam")}</li><li>{t("acct.tipWait")}</li><li>{t("acct.tipWrong")}</li>
      </ul>
      <button type="button" className="btn-ghost w-full justify-center" disabled={pending || wait > 0} onClick={resend}>
        {wait > 0 ? t("acct.resendIn", { s: wait }) : t("acct.resend")}
      </button>
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
      <a href={loginHref} className="btn w-full justify-center">{t("auth.toLogin")}</a>
    </div>
  );
}
