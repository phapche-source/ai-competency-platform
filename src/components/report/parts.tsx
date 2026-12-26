import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { getSessionUser, hasAnyRole, requireRole } from "@/lib/auth";
import { FRAMEWORKS } from "@/components/fields";
import { FUNNEL_KEYS, REPORT_ROLES, REPORTS, type Funnel, type ReportHref, type SchoolReport, type Scores } from "@/lib/report/types";
import type { period } from "@/lib/report/period";
import { Bars } from "./charts";

/** Title, tabs the person may open, and the page itself. */
export async function ReportPage({ href, lead, children }: { href: ReportHref; lead?: string; children: React.ReactNode }) {
  await requireRole(REPORT_ROLES);
  const [user, { t }] = await Promise.all([getSessionUser(), getT()]);
  const here = REPORTS.find((r) => r.href === href)!;
  const allowed = hasAnyRole(user, [...here.roles]);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t("rpt.title")}</h1>
      <nav aria-label={t("rpt.title")} className="flex flex-wrap gap-2 text-sm">
        {REPORTS.filter((r) => hasAnyRole(user, [...r.roles])).map((r) => (
          <Link key={r.href} href={r.href} aria-current={r.href === href ? "page" : undefined} className={r.href === href ? "btn" : "btn-ghost"}>{t(r.label)}</Link>
        ))}
      </nav>
      {allowed ? <>{lead && <p className="max-w-3xl text-sm text-slate-600">{lead}</p>}{children}</> : <p className="card text-sm text-slate-600">{t("common.notAllowed")}</p>}
    </div>
  );
}

export async function PeriodForm({ p, trial = true, framework, children }: { p: ReturnType<typeof period>; trial?: boolean; framework?: boolean; children?: React.ReactNode }) {
  const { t } = await getT();
  return (
    <form method="get" className="card flex flex-wrap items-end gap-3 text-sm">
      <label>{t("rpt.from")}<input type="date" name="from" defaultValue={p.from} className="input mt-1 block" /></label>
      <label>{t("rpt.to")}<input type="date" name="to" defaultValue={p.to} className="input mt-1 block" /></label>
      {framework && <label>{t("rpt.framework")}<select name="framework" defaultValue={p.framework ?? ""} className="input mt-1 block"><option value="">{t("rpt.all")}</option>{FRAMEWORKS.map((f) => <option key={f.value}>{f.value}</option>)}</select></label>}
      {children}
      {trial && <label className="flex items-center gap-2 py-2"><input type="checkbox" name="trial" defaultChecked={p.trial} />{t("rpt.trial")}</label>}
      <button className="btn">{t("rpt.view")}</button>
    </form>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return <section className="card min-w-0 space-y-3"><h2 className="font-semibold">{title}</h2>{children}{note && <p className="text-xs text-slate-500">{note}</p>}</section>;
}

export function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="tbl"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j ? "tabular-nums" : ""}>{c ?? "—"}</td>)}</tr>)}</tbody></table>
    </div>
  );
}

export async function FunnelCard({ f }: { f: Funnel }) {
  const { t } = await getT();
  return <Section title={t("rpt.funnel")} note={t("rpt.funnelNote")}><Bars rows={FUNNEL_KEYS.map((k) => ({ label: t(`rpt.${k}` as MessageKey), value: f[k] }))} />{f.cancelled > 0 && <p className="text-sm text-slate-600">{t("rpt.cancelled")}: {f.cancelled}</p>}</Section>;
}

export async function ScoreCard({ s, title }: { s: Scores; title?: string }) {
  const { t } = await getT();
  return (
    <Section title={title ?? t("rpt.scores")}>
      {!s.people ? <p className="text-sm text-slate-500">{t("rpt.none")}</p> : s.hidden ? <p className="text-sm text-slate-600">{t("rpt.people")}: {s.people}. {t("rpt.hidden")}</p> : (
        <div className="grid gap-6 md:grid-cols-2">
          <div><p className="mb-2 text-sm">{t("rpt.average")}: <b>{s.average}%</b> · {t("rpt.people")}: {s.people}</p><p className="text-xs text-slate-500">{t("rpt.domains")}</p><Bars max={100} unit="%" rows={(s.domains ?? []).map((d) => ({ label: t("rpt.domain", { d: d.domain }), value: Number(d.percent ?? 0) }))} /></div>
          <div><p className="text-xs text-slate-500">{t("rpt.levels")}</p><Bars rows={(s.levels ?? []).map((l) => ({ label: l.level === "-" ? t("rpt.noLevel") : l.level, value: l.n }))} /></div>
        </div>
      )}
    </Section>
  );
}

export async function SchoolView({ r }: { r: SchoolReport }) {
  const { t } = await getT();
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">{t("rpt.schoolLead")}</p>
      <FunnelCard f={r.funnel} />
      <ScoreCard s={r.scores} />
      {r.by_framework.length > 1 && r.by_framework.map((f) => <ScoreCard key={f.framework} s={f.scores} title={`${t("rpt.scores")} · ${f.framework}`} />)}
      <Section title={t("rpt.batches")}><Table empty={t("rpt.none")} head={[t("rpt.batch"), t("rpt.framework"), t("rpt.examDate"), t("rpt.registered"), t("rpt.paid"), t("rpt.attended")]} rows={r.batches.map((b) => [b.code, b.framework, b.exam_date?.split("-").reverse().join("/"), b.registered, b.paid, b.attended])} /></Section>
      <Section title={t("rpt.classes")}><Table empty={t("rpt.none")} head={[t("rpt.className"), t("rpt.framework"), t("rpt.members"), t("rpt.enrolled"), t("rpt.progress")]} rows={r.classes.map((c) => [c.name, c.framework, c.members, c.enrolled, c.progress === null ? null : `${c.progress}%`])} /></Section>
    </div>
  );
}
