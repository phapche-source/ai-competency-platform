import Link from "next/link";
import type { Impact } from "@/lib/nacat/types";
import { Fold, RpcForm } from "../../form";
import { Area, Empty, Grid, Pick, Section, Table, Tag, Text, Tick, Ticks, toneOf } from "../../ui";
import { codesOf, evidenceOptions, Gates, indicatorOptions, rights, Scorecard, tr, type TabProps } from "./shared";

/** Scorecard, gates, agreement and the two council signatures (UC-457, 458). */
export function Conclusion({ f, x }: TabProps) {
  const { t, day } = x;
  const T = tr(x);
  const { on, role } = rights(f);
  const c = f.compute, d = f.decision;
  if (!c) return <Section title={t("nacat.tab.conclusion")}><Empty>{t("nacat.waitCouncil")}</Empty></Section>;
  const signer = on("COUNCIL") && role === "COUNCIL";
  return (
    <div className="space-y-5">
      <Section title={t("nacat.outcomePick")} aside={on("CONCLUDED") && <Link className="btn-ghost" href={`/nacat/dot/${f.round.id}/bao-cao`}>{t("nacat.report")}</Link>}>
        {on("CONCLUDED") && d ? <div className="space-y-1 text-sm"><p className="text-xl font-bold text-[var(--navy)]">{T(`nacat.outcome.${d.outcome}`)}</p><p className="whitespace-pre-line">{d.rationale}</p><p className="text-slate-600">{t("nacat.signedBy")}: {d.signer1_name}, {d.signer2_name} · {day(d.signed2_at)}</p>{d.verify_code && <p>{t("nacat.verifyIs", { code: d.verify_code })}</p>}</div>
          : <p className="text-sm">{t("nacat.computed")} ({t("nacat.provisional")}): <Tag tone={toneOf(c.outcome)}>{T(`nacat.outcome.${c.outcome}`)}</Tag></p>}
        {!on("CONCLUDED") && d && <div className="rounded-lg bg-[var(--sky)] p-3 text-sm"><b>{t("nacat.proposal")}: {T(`nacat.outcome.${d.outcome}`)}</b><p className="whitespace-pre-line">{d.rationale}</p><p className="text-slate-600">{d.signer1_name}</p></div>}
        {!on("COUNCIL", "CONCLUDED") && <Empty>{t("nacat.waitCouncil")}</Empty>}
        {signer && !d && <RpcForm fn="sign" args={{ p_round: f.round.id }} submit={t("nacat.signFirst")}><p className="text-sm text-slate-600">{t("nacat.signNote")}</p><Pick required label={t("nacat.outcomePick")} name="p_outcome" value={c.outcome} options={["ACHIEVED", "CONDITIONAL", "NOT_ACHIEVED", "INSUFFICIENT"].map((k) => [k, T(`nacat.outcome.${k}`)])} /><Area required label={t("nacat.rationale")} name="p_rationale" /></RpcForm>}
        {signer && d && (d.signer1 === f.me.email ? <Empty>{t("nacat.signedFirst")}</Empty> : <RpcForm fn="sign" args={{ p_round: f.round.id, p_outcome: d.outcome, p_rationale: null }} submit={t("nacat.signSecond")} confirm={t("nacat.signConfirm")} />)}
      </Section>
      <Section title={t("nacat.scorecard")}><Scorecard f={f} x={x} /></Section>
      <Section title={t("nacat.gatesTitle")}><Gates f={f} x={x} /></Section>
      {f.me.inside && <p className="text-sm text-slate-600">{c.agreement.pairs ? t("nacat.agreement", { a: x.num(c.agreement.agree), n: c.agreement.pairs, k: x.num(c.agreement.kappa) }) : t("nacat.agreementNone")}</p>}
      {on("CONCLUDED") && <Section title={t("nacat.indicator")}><Table head={[t("nacat.code"), t("nacat.indicator"), t("nacat.tab.result")]}>{f.indicators.map((i) => { const k = f.finals.find((z) => z.indicator_id === i.id); return <tr key={i.id}><td>{i.code}</td><td>{x.two(i.title_vi, i.title_en)}</td><td>{k ? <Tag tone={toneOf(k.result)}>{T(`nacat.result.${k.result}`)}</Tag> : "—"}</td></tr>; })}</Table></Section>}
    </div>
  );
}

/** Change against the comparison group, worded so nobody reads it as proof when there is none (UC-461). */
export function ImpactLine({ m, f, x }: { m: Impact } & Pick2) {
  const { t, num } = x;
  const T = tr(x);
  const small = f.version.rules.small_group ?? 10;
  const word = (d: number) => T(d === 0 ? "nacat.same" : (d < 0) === m.lower_is_better ? "nacat.better" : "nacat.worse");
  const u = f.scope.use_cases?.find((k) => k.id === m.use_case_id);
  const own = m.ai_after - m.ai_before;
  const did = m.cmp_before != null && m.cmp_after != null ? own - (m.cmp_after - m.cmp_before) : null;
  return (
    <div className="space-y-1 text-sm">
      <p><b>{m.metric}</b> ({m.unit}) · {u?.code} {u?.name} <Tag>{t("nacat.confidence")}: {T(`nacat.risks.${m.confidence}`)}</Tag></p>
      <p className="text-slate-600">{m.definition} · {t("nacat.sampleSize")}: {m.sample_size < small ? `< ${small}` : m.sample_size}{m.usage_rate != null && ` · ${t("nacat.usageRate")}: ${num(m.usage_rate)}`}</p>
      {m.sample_size < small ? <p className="text-amber-800">{t("nacat.smallHidden", { n: small })}</p> : <>
        <p>{t("nacat.aiBefore")} {num(m.ai_before)} → {num(m.ai_after)} ({t("nacat.change")} {num(own)}, {word(own)})</p>
        {did == null ? <p className="text-amber-800">{t("nacat.noCmp")}</p> : <p>{t("nacat.cmpBefore")} {num(m.cmp_before)} → {num(m.cmp_after)} · <b>{t("nacat.did")}: {num(did)}, {word(did)}</b></p>}</>}
      <p className="text-slate-600">{t("nacat.source")}: {m.source}{m.confounders && ` · ${t("nacat.confounders")}: ${m.confounders}`}{m.side_effects && ` · ${t("nacat.sideEffects")}: ${m.side_effects}`}</p>
    </div>
  );
}
type Pick2 = Pick<TabProps, "f" | "x">;

export function ImpactTab({ f, x }: TabProps) {
  const { t } = x;
  const T = tr(x);
  const { on, rater, writer } = rights(f);
  const write = (rater || writer) && on("EVIDENCE", "ASSESSING", "REVIEW");
  return (
    <Section title={t("nacat.tab.impact")} lead={t("nacat.impactLead")}>
      {f.impacts.length ? f.impacts.map((m) => <div key={m.id} className="space-y-2 border-b border-slate-100 pb-4 last:border-0"><ImpactLine m={m} f={f} x={x} />{write && <RpcForm ghost fn="impact_save" args={{ p_round: f.round.id, p: { id: m.id, remove: true } }} submit={t("nacat.remove")} confirm={`${t("nacat.remove")}: ${m.metric}?`} />}</div>) : <Empty>{t("nacat.noImpact")}</Empty>}
      {write && <Fold title={t("nacat.impactAdd")}><RpcForm reset fn="impact_save" args={{ p_round: f.round.id }} submit={t("desk.save")}><Grid>
        <Pick required label={t("nacat.useCase")} name="use_case_id" options={(f.scope.use_cases ?? []).map((u) => [u.id, `${u.code} · ${u.name}`])} /><Text required label={t("nacat.metric")} name="metric" />
        <Area required rows={2} label={t("nacat.definition")} name="definition" /><Text required label={t("nacat.unitOf")} name="unit" /><Tick name="lower_is_better" label={t("nacat.lower")} checked />
        <Text type="date" label={t("nacat.adopted")} name="adopted_on" /><Text type="number" min={0} max={100} step="any" label={t("nacat.usageRate")} name="usage_rate" /><Text required type="number" min={1} label={t("nacat.sampleSize")} name="sample_size" />
        <Pick label={t("nacat.confidence")} name="confidence" value="LOW" options={["LOW", "MEDIUM", "HIGH"].map((k) => [k, T(`nacat.risks.${k}`)])} />
        <Text required type="number" step="any" label={t("nacat.aiBefore")} name="ai_before" /><Text required type="number" step="any" label={t("nacat.aiAfter")} name="ai_after" /><Text type="number" step="any" label={t("nacat.cmpBefore")} name="cmp_before" /><Text type="number" step="any" label={t("nacat.cmpAfter")} name="cmp_after" />
        <Text required wide label={t("nacat.source")} name="source" /><Area rows={2} label={t("nacat.confounders")} name="confounders" /><Area rows={2} label={t("nacat.sideEffects")} name="side_effects" />
      </Grid></RpcForm></Fold>}
    </Section>
  );
}

/** Corrective actions and re-assessment (UC-459, 460). */
export function Actions({ f, x }: TabProps) {
  const { t, day } = x;
  const T = tr(x);
  const { on, role, writer } = rights(f);
  const again = f.me.manager && on("CONCLUDED") && !f.child && (f.decision?.outcome !== "ACHIEVED" || f.feedback.some((k) => k.kind === "APPEAL" && k.status === "CHANGED"));
  return (
    <Section title={t("nacat.tab.actions")}>
      {f.actions.length ? f.actions.map((a) => (
        <div key={a.id} className="space-y-2 border-b border-slate-100 pb-4 text-sm last:border-0">
          <p><b>{a.action}</b> <Tag tone={toneOf(a.status)}>{T(`nacat.actStatus.${a.status}`)}</Tag> {a.overdue && <Tag tone="bad">{t("nacat.overdue")}</Tag>}</p>
          <p className="text-slate-600">{a.indicator_id && `${codesOf(f, [a.indicator_id])} · `}{t("nacat.gap")}: {a.gap} · {t("nacat.actOwner")}: {a.owner_name} · {t("nacat.due")}: {day(a.due_date)}</p>
          {a.close_note && <p>{t("nacat.doneNote")}: {a.close_note} ({f.evidence.find((e) => e.id === a.close_evidence_id)?.code})</p>}{a.return_note && <p className="text-amber-800">{a.return_note}</p>}
          {writer && on("CONCLUDED") && a.status !== "CLOSED" && <Fold title={t("nacat.actSubmit")}><RpcForm fn="action_submit" args={{ p_id: a.id }} submit={t("nacat.actSubmit")}><Area required rows={2} label={t("nacat.doneNote")} name="p_note" value={a.close_note} /><Pick required label={t("nacat.closeEvidence")} hint={t("nacat.closeEvidenceHint")} name="p_evidence" value={a.close_evidence_id} empty="" options={evidenceOptions(f, f.evidence.filter((e) => e.status !== "SUPERSEDED" && !e.from_parent))} /></RpcForm></Fold>}
          {role && role !== "COUNCIL" && on("CONCLUDED") && a.status === "SUBMITTED" && <div className="flex flex-wrap items-end gap-3"><RpcForm fn="action_close" args={{ p_id: a.id, p_ok: true, p_note: null }} submit={t("nacat.actClose")} /><RpcForm ghost className="flex flex-wrap items-end gap-2" fn="action_close" args={{ p_id: a.id, p_ok: false }} submit={t("nacat.returnIt")}><Text required label={t("nacat.note")} name="p_note" /></RpcForm></div>}
        </div>
      )) : <Empty>{t("nacat.noActions")}</Empty>}
      {role && on("ASSESSING", "REVIEW", "COUNCIL", "CONCLUDED") && <Fold title={t("nacat.actAdd")}><RpcForm reset fn="action_save" args={{ p_round: f.round.id }} submit={t("desk.save")}><Grid>
        <Pick wide label={t("nacat.indicator")} name="indicator_id" empty="—" options={indicatorOptions(f, x)} /><Area required rows={2} label={t("nacat.gap")} name="gap" /><Area required rows={2} label={t("nacat.action")} name="action" /><Text required label={t("nacat.actOwner")} name="owner_name" /><Text required type="date" label={t("nacat.due")} name="due_date" />
      </Grid></RpcForm></Fold>}
      {again && <div><p className="mb-2 text-sm text-slate-600">{t("nacat.reassessNote")}</p><RpcForm fn="reassess" args={{ p_round: f.round.id }} submit={t("nacat.reassess")} confirm={t("nacat.reassessConfirm")} goTo="/nacat/dot/{id}" /></div>}
    </Section>
  );
}

/** Feedback and appeals; an appeal goes to somebody outside this round (UC-462, 463). */
export function FeedbackTab({ f, x }: TabProps) {
  const { t, day } = x;
  const T = tr(x);
  const { on, writer, role } = rights(f);
  const v = f.version.rules;
  const outside = f.staff.filter((s) => s.roles.some((k) => k === "REVIEWER" || k === "COUNCIL") && !f.team.some((p) => p.email === s.email));
  return (
    <Section title={t("nacat.tab.feedback")} lead={t("nacat.fbRules", { d: v.appeal_days ?? 15 })}>
      {f.feedback.length ? f.feedback.map((k) => {
        const open = k.status === "RECEIVED" || k.status === "REVIEWING";
        const mine = k.kind === "APPEAL" ? k.handler === f.me.email : f.me.inside && (f.me.manager || role === "LEAD");
        return (
          <div key={k.id} className="space-y-2 border-b border-slate-100 pb-4 text-sm last:border-0">
            <p><b>{T(`nacat.fbKind.${k.kind}`)}</b> · {day(k.created_at)} <Tag tone={open ? "warn" : "good"}>{T(`nacat.fbStatus.${k.status}`)}</Tag> {open && k.due_date && <span className="text-slate-500">{t("nacat.dueBy", { d: day(k.due_date) })}</span>}</p>
            {k.indicator_ids.length > 0 && <p className="text-slate-600">{codesOf(f, k.indicator_ids)}</p>}<p className="whitespace-pre-line">{k.content}</p>{k.answer && <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3">{k.answer}</p>}
            {k.kind === "APPEAL" && k.status === "RECEIVED" && f.me.manager && <RpcForm fn="feedback_answer" args={{ p_id: k.id, p_status: null, p_answer: null }} submit={t("nacat.assign")}><Pick required label={t("nacat.handler")} name="p_handler" options={outside.map((s) => [s.email, s.name])} /></RpcForm>}
            {open && mine && <RpcForm fn="feedback_answer" args={{ p_id: k.id, p_handler: null, p_status: null }} submit={t("nacat.reply")}>{k.kind === "APPEAL" && <Pick required label={t("nacat.decision")} name="p_status" options={["UPHELD", "CHANGED"].map((s) => [s, T(`nacat.fbStatus.${s}`)])} />}<Area required label={t("nacat.reply")} name="p_answer" /></RpcForm>}
          </div>
        );
      }) : <Empty>{t("nacat.noFeedback")}</Empty>}
      {writer && on("CONCLUDED") && <Fold title={t("nacat.fbAdd")}><RpcForm reset fn="feedback_add" args={{ p_round: f.round.id }} submit={t("nacat.fbAdd")}><Grid>
        <Pick required label={t("nacat.kind")} name="kind" options={[["FEEDBACK", t("nacat.fbKind.FEEDBACK")], ...(f.me.org_role === "OWNER" ? [["APPEAL", t("nacat.fbKind.APPEAL")] as [string, string]] : [])]} /><span /><Area required label={t("nacat.fbContent")} name="content" /><Ticks label={t("nacat.fbIndicators")} name="indicator_ids" options={indicatorOptions(f, x)} />
      </Grid></RpcForm></Fold>}
    </Section>
  );
}

export function Log({ f, x }: TabProps) {
  const T = tr(x);
  const name = (a: string) => { const k = `nacat.logs.${a}`; const s = T(k); return s === k ? a : s; };
  return <Section title={T("nacat.tab.log")}><Table head={[T("nacat.when"), T("nacat.actor"), T("nacat.action"), T("nacat.note")]}>{f.events.map((e, i) => <tr key={i}><td className="whitespace-nowrap">{x.time(e.at)}</td><td>{e.actor}</td><td>{name(e.action)}</td><td>{e.detail}</td></tr>)}</Table></Section>;
}
