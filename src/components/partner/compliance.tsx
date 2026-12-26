import Link from "next/link";
import { Badge, vnDate } from "@/components/fields";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { rpc } from "@/lib/rpc";
import type { Compliance } from "@/lib/partner/types";

/** Candidate file check, for staff (everyone) and schools (their own candidates; the database decides). */
export async function ComplianceView({ base, q, missing }: { base: string; q?: string; missing?: string }) {
  const { t } = await getT();
  const { data, error } = await rpc<Compliance>("app_candidate_compliance", { p_query: q ?? "", p_only_missing: missing === "1" });
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("pt.fTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("pt.fLead")}</p></div>
      <form className="card flex flex-wrap items-end gap-3 text-sm" action={base}>
        <input name="q" defaultValue={q} aria-label={t("pt.search")} className="input !w-64 max-w-full" />
        <label className="flex items-center gap-2 pb-2"><input type="checkbox" name="missing" value="1" defaultChecked={missing === "1"} />{t("pt.fOnly")}</label>
        <button className="btn">{t("pt.search")}</button>
        {(q || missing) && <Link href={base} className="btn-ghost">{t("pt.all")}</Link>}
      </form>
      {error && <p className="card text-red-700">{error}</p>}
      {data && (
        <section className="card overflow-x-auto">
          <p className="mb-3 text-sm font-semibold">{t("pt.fSummary", { ok: data.complete, all: data.total })}</p>
          <table className="tbl">
            <thead><tr><th>{t("ops.name")}</th><th>{t("pt.bDate")}</th><th>{t("pt.framework")}</th><th>{t("pt.status")}</th></tr></thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.full_name}</b><br /><span className="text-slate-500">{r.candidate_code} · {r.email}</span></td>
                  <td className="whitespace-nowrap">{vnDate(r.exam_date)}</td><td>{r.framework_code ?? "—"}</td>
                  <td><span className="flex flex-wrap gap-1">
                    {r.missing.length ? r.missing.map((m) => <Badge key={m} tone="warn">{t(`pt.m${m}` as MessageKey)}</Badge>) : <Badge tone="good">{t("pt.fOk")}</Badge>}
                    {r.minor && <Badge>{t("pt.fMinor")}</Badge>}{r.has_accommodation && <Badge>{t("pt.fSupport")}</Badge>}
                  </span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.rows.length && <p className="py-3 text-sm text-slate-500">{t("pt.none")}</p>}
        </section>
      )}
    </div>
  );
}
