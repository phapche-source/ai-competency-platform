import Link from "next/link";
import { redirect } from "next/navigation";
import { theoryCoverage } from "@/lib/bank/coverage";
import { readRpc } from "@/lib/admin-rpc";
import { getT } from "@/i18n/server";
import { CENTER_ROLES, CHECKIN_ROLES, hasAnyRole, requireRole, STAFF_ROLES, TRACK_ROLES, VENUE_ROLES } from "@/lib/auth";
import { loadSchedule } from "@/lib/booking/server";
import { formatExamDate, vnToday } from "@/lib/booking/types";

export default async function Page({ searchParams }: { searchParams: Promise<{ ck?: string; d?: string }> }) {
  const user = await requireRole([...STAFF_ROLES, ...TRACK_ROLES, ...CENTER_ROLES, ...VENUE_ROLES]);
  // People limited to one exam centre or one F group go straight to their own desk.
  if (!hasAnyRole(user, STAFF_ROLES)) redirect(hasAnyRole(user, VENUE_ROLES) ? "/quan-tri/dieu-hanh" : hasAnyRole(user, CENTER_ROLES) ? "/quan-tri/check-in" : "/quan-tri/ngan-hang");
  const [rows, { t, locale }, { centers }, { ck, d = "" }, reviews] = await Promise.all([theoryCoverage(), getT(), loadSchedule(), searchParams, readRpc<{ id: string; days: number; active: boolean }[]>("app_review_calendar")]);
  const due = (reviews.data ?? []).filter((r) => r.active && r.days <= 30);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : vnToday();
  return (
    <div className="space-y-6">
      {due.length > 0 && (
        <section className="card border-amber-300 bg-amber-50 text-sm">
          <h2 className="font-semibold">{t("acad.rv.due")}</h2>
          <p>{t("acad.rv.dueLine", { n: due.length, m: due.filter((r) => r.days < 0).length })} <Link className="underline" href="/quan-tri/khung/ra-soat">{t("acad.rv.tab")}</Link></p>
        </section>
      )}
      <section id="cam-ket" className="card space-y-3">
        <h2 className="text-lg font-semibold">{t("dc.title")}</h2>
        <p className="text-sm text-slate-600">{t("dc.lead")}</p>
        <div className="flex flex-wrap items-end gap-3">
          {hasAnyRole(user, CHECKIN_ROLES) && (
            <form action="/quan-tri/cam-ket/pdf" className="flex flex-wrap items-end gap-3">
              <label className="text-sm">{t("dc.date")}<input name="d" type="date" required defaultValue={date} className="input mt-1" /></label>
              <label className="text-sm">{t("dc.center")}
                <select name="center" className="input mt-1">
                  <option value="">{t("dc.all")}</option>
                  {centers.map((c) => <option key={c.id} value={c.code}>{c.name}</option>)}
                </select>
              </label>
              <button className="btn">{t("dc.export")}</button>
            </form>
          )}
          <a className="btn-ghost" href="/quan-tri/cam-ket/pdf?blank=1">{t("dc.blank")}</a>
        </div>
        {ck === "0" && <p className="text-sm text-amber-700">{t("dc.none", { date: formatExamDate(date, locale) })}</p>}
        <p className="text-xs text-slate-500">{t("dc.one")}</p>
      </section>
      <h1 className="text-2xl font-bold">{t("adm.ovTitle")}</h1>
      <p className="text-sm text-slate-600">{t("adm.ovLead")}</p>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("adm.population")}</th><th>{t("adm.blueprint")}</th><th>{t("adm.haveNeed")}</th><th>{t("adm.easy")}</th><th>{t("adm.medium")}</th><th>{t("adm.hard")}</th><th>{t("adm.readyActive")}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.population}>
                <td><Link className="font-medium text-[var(--brand)]" href={`/quan-tri/ngan-hang?f=${r.population}`}>{r.population}</Link></td>
                <td className="text-xs">{r.blueprint ?? <span className="text-red-600">{t("adm.none")}</span>}</td>
                <td className={r.total >= r.target ? "text-green-700" : "text-amber-700"}>{r.total} / {r.target}</td>
                {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                  <td key={d} className={r.byDifficulty[d].have >= r.byDifficulty[d].need ? "text-green-700" : "text-amber-700"}>
                    {r.byDifficulty[d].have} / {r.byDifficulty[d].need}
                  </td>
                ))}
                <td>{r.ready}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
