import { hasAnyRole, CHECKIN_ROLES, requireRole } from "@/lib/auth";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { WATCH_VIEW, type OfflinePackage } from "../shared";
import { WatchTabs } from "../tabs";
import { DecidePackage, ImportForm } from "./forms";

export default async function OfflinePage() {
  const user = await requireRole(WATCH_VIEW);
  const [{ t, locale }, r] = await Promise.all([getT(), readRpc<OfflinePackage[]>("app_offline_packages", { p_limit: 100 })]);
  const at = (d: string | null) => (d ? new Date(d).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("ew.offTitle")}</h1>
      <WatchTabs on="/nap-bai" />
      <p className="max-w-3xl text-sm text-slate-600">{t("ew.offLead")}</p>
      <ImportForm />
      {r.error !== undefined ? <p className="card text-red-700">{r.error}</p> : !r.data.length ? <p className="card text-sm text-slate-600">{t("ew.offNone")}</p> : (
        <ul className="space-y-3">
          {r.data.map((p) => (
            <li key={p.id} className="card space-y-2 text-sm">
              <p className="flex flex-wrap items-center gap-2"><b>{p.name ?? p.code}</b><span className="font-mono text-xs text-slate-500">{p.code}</span><span className="badge ml-auto">{t(`ew.offSt.${p.status}`)}</span></p>
              <p>{t("ew.offSum", { n: p.summary.answers, last: at(p.summary.last_at), end: at(p.summary.deadline) })}{p.summary.late > 0 && <span className="text-red-700"> {t("ew.offLate", { n: p.summary.late })}</span>}</p>
              <p className="text-slate-600">{t("ew.offBy", { name: p.uploaded_by ?? "", at: at(p.uploaded_at), why: p.reason })}</p>
              {p.status !== "PENDING" && <p className="text-slate-600">{t("ew.offDecided", { name: p.decided_by ?? "", note: p.note ?? "" })}{p.result?.applied != null && ` ${t("ew.offResult", { n: p.result.applied, m: p.result.skipped ?? 0 })}`}</p>}
              {p.status === "PENDING" && (hasAnyRole(user, CHECKIN_ROLES) && !p.mine ? <DecidePackage id={p.id} /> : <p className="text-amber-800">{t("ew.offWait")}</p>)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
