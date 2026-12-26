import Link from "next/link";
import { CHECKIN_ROLES, requireRole } from "@/lib/auth";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { Pager, PAGE_SIZE } from "../pager";
import type { CaseRow } from "./shared";

const VIEWS = ["OPEN", "CLOSED", "ALL"] as const;

export default async function Cases({ searchParams }: { searchParams: Promise<{ s?: string; p?: string }> }) {
  await requireRole(CHECKIN_ROLES);
  const sp = await searchParams;
  const view = VIEWS.find((v) => v === sp.s) ?? "OPEN";
  const page = Math.max(1, Math.trunc(Number(sp.p)) || 1);
  const [{ t, locale }, r] = await Promise.all([getT(), readRpc<{ total: number; rows: CaseRow[] }>("app_cases", { p_status: view, p_limit: PAGE_SIZE, p_offset: (page - 1) * PAGE_SIZE })]);
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold">{t("ew.caseTitle")}</h1><p className="mt-1 max-w-3xl text-sm text-slate-600">{t("ew.caseLead")}</p></div>
      <nav className="flex flex-wrap gap-2 text-sm">{VIEWS.map((v) => <Link key={v} href={`?s=${v}`} className={v === view ? "btn" : "btn-ghost"}>{t(`ew.caseView.${v}`)}</Link>)}</nav>
      {r.error !== undefined ? <p className="card text-red-700">{r.error}</p> : !r.data.rows.length ? <p className="card text-slate-600">{t("ew.caseNone")}</p> : (
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>{t("ew.incType")}</th><th>{t("admin.pqCandidate")}</th><th>{t("ew.caseState")}</th><th>{t("ew.caseOpened")}</th></tr></thead>
          <tbody>{r.data.rows.map((c) => (
            <tr key={c.id}>
              <td><Link className="text-[var(--brand)] underline" href={`/quan-tri/liem-chinh/${c.id}`}>{t(`ew.inc.${c.type}` as "ew.inc.OTHER")}</Link><div className="text-xs text-slate-500">{t(`ew.incSev.${c.severity}` as "ew.incSev.low")}</div></td>
              <td>{c.name}<div className="font-mono text-xs text-slate-500">{c.code}</div></td>
              <td>{t(`ew.incSt.${c.status}`)}{c.status === "reviewing" && <div className="text-xs text-amber-800">{t(c.proposed ? "ew.caseWaitSign" : c.notified ? "ew.caseTold" : "ew.caseNotTold")}</div>}</td>
              <td className="text-xs">{new Date(c.opened_at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" })}<div className="text-slate-500">{c.opened_by}</div></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <Pager page={page} total={r.data?.total ?? 0} query={{ s: view }} />
    </div>
  );
}
