import Link from "next/link";
import { notFound } from "next/navigation";
import { nacatMe, nacatText, readNacat } from "@/lib/nacat/server";
import type { RoundFile } from "@/lib/nacat/types";
import { UUID } from "@/lib/rpc-error";
import { PrintButton } from "../../../form";
import { Table } from "../../../ui";
import { ImpactLine } from "../result";
import { codesOf, Gates, Scorecard, tr } from "../shared";

/** Report of a concluded round, for printing or saving as PDF from the browser (UC-458). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [me, x] = await Promise.all([nacatMe(`/nacat/dot/${id}/bao-cao`), nacatText()]);
  const f = me && (await readNacat<RoundFile>("round", { p_round: id }));
  if (!f || !(f.me.inside || f.me.org_role)) notFound();
  const { t, day } = x;
  const T = tr(x);
  const d = f.decision;
  if (f.round.status !== "CONCLUDED" || !d) return <p className="card">{t("nacat.repNone")}</p>;
  const out = f.scope.use_cases?.filter((u) => !u.in_scope) ?? [];
  const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-6 break-after-avoid border-b border-slate-300 pb-1 text-lg font-semibold">{children}</h2>;
  return (
    <article className="nacat-report mx-auto max-w-4xl space-y-3 bg-white p-6 text-sm print:max-w-none print:p-0">
      <div className="flex justify-between print:hidden"><Link className="text-[var(--blue)] underline" href={`/nacat/dot/${id}`}>← {f.round.code}</Link><PrintButton label={t("nacat.repPrint")} /></div>
      {f.round.is_pilot && <p className="border-2 border-amber-600 p-2 text-center font-bold text-amber-800">{t("nacat.repPilot")}</p>}
      <h1 className="text-center text-2xl font-bold">{t("nacat.repTitle")}</h1><p className="text-center text-base font-semibold">{f.org.name}</p><p className="text-center">{f.round.code} · {f.version.code}</p>
      <H>{t("nacat.repScope")}</H>
      <p>{t("nacat.period")}: {day(f.round.period_from)} – {day(f.round.period_to)}. {t("nacat.domains")}: {f.domains.map((k) => k.code).join(", ")}.</p>
      <ul className="list-disc pl-5">{f.scope.use_cases?.filter((u) => u.in_scope).map((u) => <li key={u.id}>{u.code} · {u.name}: {u.objective}</li>)}</ul>
      {out.length > 0 && <p>{t("nacat.repOutOfScope")}: {out.map((u) => `${u.name} (${u.scope_reason})`).join("; ")}</p>}
      <H>{t("nacat.repMethod")}</H>
      <p>{t("nacat.repMethodText", { e: f.evidence.filter((e) => e.status === "ACCEPTED").length, s: f.samples.length, r: f.compute?.roles ?? 0, n: f.team.filter((p) => p.role === "LEAD" || p.role === "ASSESSOR").length })}</p>
      <p>{f.team.map((p) => `${p.name} (${T(`nacat.teamRole.${p.role}`)}${p.affiliation ? `, ${p.affiliation}` : ""})`).join("; ")}</p>
      <H>{t("nacat.repConclusion")}</H>
      <p className="text-lg font-bold">{T(`nacat.outcome.${d.outcome}`)}</p><p className="whitespace-pre-line">{d.rationale}</p><Gates f={f} x={x} />
      <H>{t("nacat.repScorecard")}</H><Scorecard f={f} x={x} />
      <H>{t("nacat.repIndicators")}</H>
      <Table head={[t("nacat.code"), t("nacat.indicator"), t("nacat.tab.result")]}>{f.indicators.map((i) => { const k = f.finals.find((z) => z.indicator_id === i.id); return <tr key={i.id}><td>{i.code}</td><td>{x.two(i.title_vi, i.title_en)}{i.is_critical && ` (${t("nacat.critical")})`}</td><td>{k ? T(`nacat.result.${k.result}`) : "—"}</td></tr>; })}</Table>
      <H>{t("nacat.repFindings")}</H>
      {f.findings.length ? <ul className="list-disc pl-5">{f.findings.map((k) => <li key={k.id}>{T(`nacat.findingKind.${k.kind}`)}: {k.description}{k.control_note && ` (${t("nacat.controlled")}: ${k.control_note})`}</li>)}</ul> : <p>{t("nacat.noFindings")}</p>}
      <H>{t("nacat.repActions")}</H>
      {f.actions.length ? <Table head={[t("nacat.indicator"), t("nacat.gap"), t("nacat.action"), t("nacat.actOwner"), t("nacat.due"), t("nacat.status")]}>{f.actions.map((a) => <tr key={a.id}><td>{a.indicator_id && codesOf(f, [a.indicator_id])}</td><td>{a.gap}</td><td>{a.action}</td><td>{a.owner_name}</td><td>{day(a.due_date)}</td><td>{T(`nacat.actStatus.${a.status}`)}</td></tr>)}</Table> : <p>{t("nacat.noActions")}</p>}
      <H>{t("nacat.repImpact")}</H>
      {f.impacts.length ? f.impacts.map((m) => <ImpactLine key={m.id} m={m} f={f} x={x} />) : <p>{t("nacat.noImpact")}</p>}
      <H>{t("nacat.repSign")}</H>
      <div className="grid grid-cols-2 gap-6 text-center">{[[d.signer1_name, d.signed1_at], [d.signer2_name, d.signed2_at]].map(([n, at], i) => <div key={i}><p>{t("nacat.teamRole.COUNCIL")}</p><p className="mt-6 font-semibold">{n}</p><p>{x.time(at)}</p></div>)}</div>
      {d.verify_code && <p>{t("nacat.verifyIs", { code: d.verify_code })}</p>}
      <p className="text-xs text-slate-500">{t("nacat.repNote")}</p>
    </article>
  );
}
