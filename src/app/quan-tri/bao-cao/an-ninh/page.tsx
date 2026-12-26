import Link from "next/link";
import { Bars, Stats } from "@/components/report/charts";
import { PeriodForm, ReportPage, Section, Table } from "@/components/report/parts";
import { getT } from "@/i18n/server";
import { period, type PeriodQuery } from "@/lib/report/period";
import type { IntegrityReport } from "@/lib/report/types";
import { rpc } from "@/lib/rpc";

export default async function Page({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const p = period(await searchParams);
  const [{ t }, { data: d, error }] = await Promise.all([getT(), rpc<IntegrityReport>("app_rpt_integrity", { p_from: p.from, p_to: p.to })]);
  return (
    <ReportPage href="/quan-tri/bao-cao/an-ninh" lead={t("rpt.signalNote")}>
      <PeriodForm p={p} trial={false} />
      {error && <p className="card text-sm text-red-700">{error}</p>}
      {d && <>
        <Stats items={[
          { label: t("rpt.sessions"), value: d.sessions, note: `${t("rpt.voided")}: ${d.voided}` },
          { label: t("rpt.photos"), value: d.photos.n, note: `${d.photos.flagged} ${t("rpt.flagged")}, ${d.photos.overdue} ${t("rpt.overdue")}` },
          { label: t("rpt.items"), value: d.items.used, note: `${t("rpt.itemsMax", { n: d.items.max ?? 0 })}, ${t("rpt.itemsOver", { n: d.items.over })}` },
          { label: t("rpt.lookups"), value: d.lookups.n, note: `${d.lookups.missed} ${t("rpt.missed")} · ${t("rpt.exportsN")}: ${d.exports}` }]} />
        <div className="grid gap-5 lg:grid-cols-2">
          <Section title={t("rpt.events")}><Table empty={t("rpt.none")} head={[t("rpt.kind"), t("rpt.severityCol"), t("rpt.count"), t("rpt.sessions")]} rows={d.events.map((e) => [e.key, e.severity, e.n, e.sessions])} /></Section>
          <Section title={t("rpt.topSessions")}><Table empty={t("rpt.none")} head={[t("rpt.sessions"), t("rpt.count")]} rows={d.top_sessions.map((s) => [<Link key="l" className="text-[var(--brand)] underline" href={`/quan-tri/giam-sat/${s.id}`}>{s.code}</Link>, s.n])} /></Section>
          <Section title={t("rpt.incidents")}><Table empty={t("rpt.none")} head={[t("rpt.kind"), t("rpt.count"), t("rpt.open")]} rows={d.incidents.map((e) => [e.key, e.n, e.open])} /></Section>
          <Section title={t("rpt.actions")}>{d.actions.length ? <Bars rows={d.actions.map((a) => ({ label: a.key.replaceAll("_", " ").toLowerCase(), value: a.n }))} /> : <p className="text-sm text-slate-500">{t("rpt.none")}</p>}</Section>
        </div>
      </>}
    </ReportPage>
  );
}
