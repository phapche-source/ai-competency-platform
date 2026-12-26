import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { Pager, PAGE_SIZE } from "../pager";
import { LEVEL, WATCH_VIEW, type WatchRow } from "./shared";
import { WatchTabs } from "./tabs";

export default async function ProctorQueue({ searchParams }: { searchParams: Promise<{ q?: string; p?: string; open?: string }> }) {
  await requireRole(WATCH_VIEW);
  const sp = await searchParams;
  const search = (sp.q ?? "").trim().slice(0, 80);
  const open = sp.open === "1";
  const page = Math.max(1, Math.trunc(Number(sp.p)) || 1);
  const [{ t, locale }, r] = await Promise.all([getT(), readRpc<{ total: number; rows: WatchRow[] }>("app_watch_queue", { p_search: search, p_only_open: open, p_limit: PAGE_SIZE, p_offset: (page - 1) * PAGE_SIZE })]);
  const fmt = (d: string | null) => (d ? new Date(d).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("admin.pqTitle")}</h1>
      <WatchTabs on="" />
      <p className="max-w-3xl text-sm text-slate-600">{t("ew.queueLead")}</p>
      <form method="get" className="card flex flex-wrap items-end gap-3 text-sm">
        <label className="grow">{t("adm.pqSearch")}<input name="q" defaultValue={search} className="input mt-1 block w-full" /></label>
        <label className="flex items-center gap-2 py-2"><input type="checkbox" name="open" value="1" defaultChecked={open} />{t("ew.onlyOpen")}</label>
        <button className="btn">{t("sum.filter")}</button>
      </form>
      {r.error !== undefined ? <p className="card text-red-700">{r.error}</p> : !r.data.rows.length ? <p className="card text-slate-600">{t("ew.queueNone")}</p> : (
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>{t("admin.pqCandidate")}</th><th>{t("admin.pqSession")}</th><th>{t("ew.signal")}</th><th>{t("ew.alerts")}</th><th>{t("ew.incidents")}</th></tr></thead>
          <tbody>
            {r.data.rows.map((s) => (
              <tr key={s.id}>
                <td><Link className="text-[var(--brand)] underline" href={`/quan-tri/giam-sat/${s.id}`}>{s.name ?? s.code}</Link><div className="text-xs text-slate-500">{s.population}{s.level ? ` ${s.level}` : ""} · {t(`eo.kind.${s.part}`)}{s.test_only ? ` · ${t("ew.trial")}` : ""}</div></td>
                <td className="text-xs"><span className="font-mono">{s.code}</span><div className="text-slate-500">{fmt(s.started_at)} · {s.status === "in_progress" ? t("eo.ses.in_progress") : s.status === "expired" ? t("eo.ses.expired") : t("eo.ses.submitted")}</div></td>
                <td><span className={`rounded px-2 py-0.5 text-xs ${LEVEL[s.signal.level]}`}>{t(`ew.level.${s.signal.level}`)}</span></td>
                <td className="text-sm">{t("ew.alertCount", { c: s.signal.critical, w: s.signal.warning })}{s.signal.open > 0 && <div className="text-xs font-medium text-amber-800">{t("ew.unhandled", { n: s.signal.open })}</div>}</td>
                <td>{s.incidents || ""}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <Pager page={page} total={r.data?.total ?? 0} query={{ q: search, open: open ? "1" : undefined }} />
    </div>
  );
}
