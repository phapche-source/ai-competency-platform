import { PeriodForm, ReportPage, SchoolView } from "@/components/report/parts";
import { getT } from "@/i18n/server";
import { period, type PeriodQuery } from "@/lib/report/period";
import type { SchoolReport } from "@/lib/report/types";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";

export default async function Page({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const q = await searchParams;
  const p = period(q);
  const org = q.org && UUID.test(q.org) ? q.org : null;
  const [{ t }, orgs, report] = await Promise.all([getT(), rpc<{ id: string; name: string }[]>("app_rpt_orgs"), org ? rpc<SchoolReport>("app_rpt_school", { p_from: p.from, p_to: p.to, p_org: org, p_test: p.trial }) : null]);
  const link = new URLSearchParams({ from: p.from, to: p.to, org: org ?? "", ...(p.trial ? { trial: "on" } : {}) });
  return (
    <ReportPage href="/quan-tri/bao-cao/don-vi">
      <PeriodForm p={p}>
        <label>{t("rpt.org")}<select name="org" defaultValue={org ?? ""} className="input mt-1 block max-w-60"><option value="">—</option>{(orgs.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      </PeriodForm>
      {!org && <p className="card text-sm text-slate-600">{t("rpt.pickOrg")}</p>}
      {report?.error && <p className="card text-sm text-red-700">{report.error}</p>}
      {report?.data && <>
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{report.data.org.name}</h2><a className="btn-ghost" href={`/quan-tri/bao-cao/don-vi/pdf?${link}`}>{t("rpt.pdf")}</a></div>
        <SchoolView r={report.data} />
      </>}
    </ReportPage>
  );
}
