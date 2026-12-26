import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { addDays, vnToday } from "@/lib/booking/types";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { VerifyLog } from "./verify";

export async function generateMetadata() {
  return { title: `${(await getT()).t("lg.nav")} · V-THRIVE` };
}

type Entry = { id: string; at: string; area: string; action: string; object: string; object_id: string | null; note: string | null; actor_name: string | null };
const AREAS = ["SYSTEM", "BOOKING", "ROLE", "CREDENTIAL", "ITEM", "DOCUMENT", "ACCESS"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = 200;

export default async function ActivityLog({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; area?: string; q?: string; before?: string }> }) {
  await requireRole(["PRODUCT_OWNER", "TECH_LEAD", "DPO"]);
  const [sp, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const to = DAY.test(sp.to ?? "") ? sp.to! : vnToday();
  const from = DAY.test(sp.from ?? "") ? sp.from! : addDays(to, -7);
  const area = AREAS.includes(sp.area ?? "") ? sp.area! : "";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const { data, error } = await supabase.rpc("app_audit_log", { p_from: from, p_to: to, p_query: q || null, p_area: area || null, p_before: before });
  const rows = (data as { rows: Entry[] } | null)?.rows ?? [];
  const label = (a: string) => t(`lg.areas.${a}` as MessageKey);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("lg.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("lg.lead")}</p>
      </div>
      <form className="card grid items-end gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[auto_auto_auto_1fr_auto]">
        <label>{t("lg.from")}<input type="date" name="from" defaultValue={from} className="input mt-1" /></label>
        <label>{t("lg.to")}<input type="date" name="to" defaultValue={to} className="input mt-1" /></label>
        <label>{t("lg.area")}
          <select name="area" defaultValue={area} className="input mt-1"><option value="">{t("desk.all")}</option>{AREAS.map((a) => <option key={a} value={a}>{label(a)}</option>)}</select>
        </label>
        <label>{t("lg.q")}<input name="q" type="search" defaultValue={q} maxLength={100} className="input mt-1" /></label>
        <button className="btn justify-center">{t("desk.search")}</button>
      </form>
      <div className="flex flex-wrap items-start gap-3">
        <a className="btn-ghost" href={`/quan-tri/nhat-ky/csv?${new URLSearchParams({ from, to, area, q })}`}>{t("sx.export")}</a>
        <VerifyLog />
      </div>
      {error ? <p className="card text-red-700">{rpcError(t, error)}</p> : !rows.length ? <p className="card text-sm text-slate-600">{t("lg.empty")}</p> : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>{t("lg.when")}</th><th>{t("lg.who")}</th><th>{t("lg.what")}</th><th>{t("lg.note")}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.area}-${r.id}`}>
                  <td className="whitespace-nowrap tabular-nums">{new Date(r.at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "medium" })}</td>
                  <td>{r.actor_name ?? t("lg.sys")}</td>
                  <td><span className="font-mono text-xs">{r.action}</span><div className="text-xs text-slate-500">{label(r.area)}</div></td>
                  <td className="max-w-md break-words text-xs text-slate-600">{r.note}{r.object_id && <div className="break-all font-mono text-[11px] text-slate-400">{r.object_id}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length >= PAGE && (
        <Link className="btn-ghost" href={`/quan-tri/nhat-ky?${new URLSearchParams({ from, to, area, q, before: rows[rows.length - 1].at })}`}>{t("lg.older")}</Link>
      )}
    </div>
  );
}
