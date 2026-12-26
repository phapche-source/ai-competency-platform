import { Bars, Columns, Stats } from "@/components/report/charts";
import { FunnelCard, PeriodForm, ReportPage, ScoreCard, Section } from "@/components/report/parts";
import { getT } from "@/i18n/server";
import { period, type PeriodQuery } from "@/lib/report/period";
import type { Overview } from "@/lib/report/types";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";

const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")} đ`;

export default async function Page({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const q = await searchParams;
  const p = period(q);
  const org = q.org && UUID.test(q.org) ? q.org : null;
  const [{ t }, { data: d, error }] = await Promise.all([getT(), rpc<Overview>("app_rpt_overview", { p_from: p.from, p_to: p.to, p_framework: p.framework, p_org: org, p_test: p.trial })]);
  return (
    <ReportPage href="/quan-tri/bao-cao">
      <PeriodForm p={p} framework>
        {d && <label>{t("rpt.org")}<select name="org" defaultValue={org ?? ""} className="input mt-1 block max-w-60"><option value="">{t("rpt.all")}</option>{d.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
      </PeriodForm>
      {error && <p className="card text-sm text-red-700">{error}</p>}
      {d && <>
        {d.trial_left_out > 0 && <p className="text-sm text-amber-800">{t("rpt.trialOut", { n: d.trial_left_out })}</p>}
        <Stats items={[{ label: t("rpt.registered"), value: d.funnel.registered }, { label: t("rpt.verified"), value: vnd(d.money.verified), note: `${t("rpt.billed")}: ${vnd(d.money.billed)}` }, { label: t("rpt.certified"), value: d.funnel.certified }, { label: t("rpt.days"), value: d.days_to_result ?? "—" }]} />
        <FunnelCard f={d.funnel} />
        <div className="grid gap-5 lg:grid-cols-2">
          <Section title={t("rpt.monthReg")}><Columns label={t("rpt.monthReg")} rows={(d.months ?? []).map((m) => ({ label: `${m.month.slice(5)}/${m.month.slice(2, 4)}`, value: m.registered }))} /></Section>
          <Section title={t("rpt.monthMoney")}><Columns label={t("rpt.monthMoney")} rows={(d.months ?? []).map((m) => ({ label: `${m.month.slice(5)}/${m.month.slice(2, 4)}`, value: Math.round(m.verified / 100_000) / 10 }))} /></Section>
          <Section title={t("rpt.byFramework")}><Bars rows={d.frameworks.map((f) => ({ label: f.key === "?" ? t("rpt.unknown") : f.key, value: f.n }))} /></Section>
          <Section title={t("rpt.byRegion")}><Bars rows={d.regions.map((f) => ({ label: f.key === "?" ? t("rpt.unknown") : f.key, value: f.n }))} /></Section>
          <Section title={t("rpt.channel")}><Bars rows={[{ label: t("rpt.school"), value: d.channels.school }, { label: t("rpt.individual"), value: d.channels.individual }]} /></Section>
        </div>
        <ScoreCard s={d.scores} />
      </>}
    </ReportPage>
  );
}
