import { Stats } from "@/components/report/charts";
import { PeriodForm, ReportPage, Section, Table } from "@/components/report/parts";
import { getT } from "@/i18n/server";
import { period, type PeriodQuery } from "@/lib/report/period";
import type { RaterReport } from "@/lib/report/types";
import { rpc } from "@/lib/rpc";

const pc = (n: number | null) => (n === null ? "—" : `${n}%`);

export default async function Page({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const p = period(await searchParams);
  const [{ t }, { data: d, error }] = await Promise.all([getT(), rpc<RaterReport>("app_rpt_raters", { p_from: p.from, p_to: p.to })]);
  return (
    <ReportPage href="/quan-tri/bao-cao/giam-khao" lead={t("rpt.raterLead")}>
      <PeriodForm p={p} trial={false} />
      {error && <p className="card text-sm text-red-700">{error}</p>}
      {d && <>
        <Stats items={[{ label: t("rpt.qwk"), value: d.overall.qwk ?? "—", note: `${t("rpt.pairs")}: ${d.overall.pairs}` }, { label: t("rpt.exact"), value: pc(d.overall.exact), note: `${t("rpt.within1")}: ${pc(d.overall.within1)}` }, { label: t("rpt.waiting"), value: d.waiting }, { label: t("rpt.gaps"), value: d.gaps_open }]} />
        <Section title={t("rpt.rater")}>
          <Table empty={t("rpt.none")} head={[t("rpt.rater"), t("rpt.done"), t("rpt.waiting"), t("rpt.hours"), t("rpt.returned"), t("rpt.pairs"), t("rpt.exact"), t("rpt.within1"), t("rpt.severity")]}
            rows={d.raters.map((r) => [r.active ? r.code : `${r.code} (${t("rpt.inactive")})`, r.done, r.waiting, r.hours, r.returned, r.pairs, pc(r.exact), pc(r.within1), r.severity === null ? null : <span key="s" className={Math.abs(r.severity) >= 0.5 ? "font-semibold text-amber-800" : ""}>{r.severity > 0 ? `+${r.severity}` : r.severity}</span>])} />
        </Section>
      </>}
    </ReportPage>
  );
}
