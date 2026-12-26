"use client";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import type { OutboxState } from "@/lib/exam/outbox";

/** Small line in the exam bar: saving, saved, or how many changes still wait on this computer. */
export function SaveStatus({ state }: { state: OutboxState }) {
  const { t } = useT();
  const waiting = state.status === "offline" || state.status === "error" || state.status === "auth";
  return (
    <span className="text-xs text-slate-500" aria-live="polite">
      {waiting && state.pending ? <span className="font-medium text-amber-700">{t("room.waiting", { n: state.pending })}</span>
        : state.status === "saving" ? t("exam.saving")
        : state.status === "saved" ? <span className="text-emerald-700">✓ {t("exam.saved")}</span>
        : null}
    </span>
  );
}

/** Tells the candidate what is wrong and that their work is safe. Shown only if the problem lasts. */
export function ConnectionNotice({ state }: { state: OutboxState }) {
  const { t } = useT();
  const bad = state.status === "offline" || state.status === "auth" || (state.status === "error" && !!state.error);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setShow(bad), bad ? 2500 : 0);
    return () => clearTimeout(id);
  }, [bad]);
  if (!show || !bad) return null;
  return (
    <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {state.status === "offline" ? <><b>{t("room.offlineTitle")}</b> {t("room.offlineText")}</>
        : state.status === "auth" ? <><b>{t("room.authTitle")}</b> {t("room.authText")} <a className="font-semibold underline" href="/dang-nhap" target="_blank" rel="noopener">{t("nav.login")}</a></>
        : <>{state.error}{state.pending ? ` ${t("room.keptHere")}` : ""}</>}
    </div>
  );
}
