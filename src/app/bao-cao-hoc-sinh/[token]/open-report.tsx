"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { openReportAction, type GuardianView } from "./actions";

export function OpenReport({ token }: { token: string }) {
  const { t, locale } = useT();
  const [view, setView] = useState<GuardianView | null>(null);
  const [busy, setBusy] = useState(false);
  const c = view?.content;
  if (c)
    return (
      <article className="card space-y-3">
        <h2 className="text-lg font-bold">{c.pupil}</h2>
        <p>{c.school} · {t("sc.grade")} {c.grade}{c.class && ` · ${c.class}`} · {c.stage.code} {locale === "vi" ? c.stage.name_vi : c.stage.name}</p>
        <table className="tbl"><tbody>{c.profile.map((r) => <tr key={r.domain}><td><b>{r.domain}</b> {locale === "vi" ? r.name.vi : r.name.en}</td><td className={r.enough ? "font-semibold" : "text-slate-500"}>{r.enough ? (r.level === "L0" ? t("sc.lv.L0") : r.level) : t("sc.notEnough")}</td></tr>)}</tbody></table>
        <p className="text-xs text-slate-500">{t("sc.profileRule")}</p>
        <p className="whitespace-pre-line">{view.message}</p>
      </article>
    );
  return (
    <form className="card space-y-3 print:hidden" onSubmit={async (e) => {
      e.preventDefault();
      const dob = String(new FormData(e.currentTarget).get("dob") ?? "");
      setBusy(true);
      setView(await openReportAction(token, dob).catch(() => ({ ok: false })));
      setBusy(false);
    }}>
      <label className="block">{t("sc.gAsk")}<input name="dob" type="date" required className="input mt-1 max-w-60" /></label>
      {view && !view.ok && <p role="alert" className="text-red-700">{t("sc.gWrong")}</p>}
      <button className="btn" disabled={busy}>{t("sc.gOpen")}</button>
    </form>
  );
}
