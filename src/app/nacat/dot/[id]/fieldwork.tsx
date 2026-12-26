import Link from "next/link";
import { ATTRS, RESULTS, type Interview } from "@/lib/nacat/types";
import { Fold, RpcForm } from "../../form";
import { Area, Empty, Grid, Pick, Section, Table, Tag, Text, Tick, Ticks, toneOf } from "../../ui";
import { EvidenceRow } from "./prepare";
import { codesOf, evidenceOptions, indicatorOptions, rights, tr, type TabProps } from "./shared";

const ROLES = ["LEADER", "PROCESS_OWNER", "OPERATOR", "DATA_SECURITY", "AFFECTED", "OTHER"];

function InterviewForm({ f, x, i }: TabProps & { i?: Interview }) {
  const { t } = x;
  const T = tr(x);
  return (
    <RpcForm fn="interview_save" args={{ p_round: f.round.id, p: { id: i?.id ?? "", status: i?.status ?? "PLANNED", summary: i?.summary ?? "" } }} submit={t("desk.save")} reset={!i}><Grid>
      <Pick required label={t("nacat.role")} name="role_code" value={i?.role_code} options={ROLES.map((k) => [k, T(`nacat.ivRole.${k}`)])} />
      <Text required label={t("nacat.person")} name="person_label" hint={t("nacat.personHint")} value={i?.person_label} />
      <Text type="datetime-local" label={t("nacat.when")} name="scheduled_at" value={x.field(i?.scheduled_at)} /><Text label={t("nacat.place")} name="place" value={i?.place} />
      <Pick label={t("nacat.interviewer")} name="interviewer" value={i?.interviewer ?? f.me.email} options={f.team.filter((p) => p.email && ["LEAD", "ASSESSOR"].includes(p.role)).map((p) => [p.email!, p.name])} />
      <Ticks label={t("nacat.domains")} name="domains" checked={i?.domains} options={f.domains.map((d) => [d.code, `${d.code} · ${x.name(d.name)}`])} />
    </Grid></RpcForm>
  );
}

/** Schedule for everyone; answer sheets for the team only (UC-451, 452). */
export function Interviews(p: TabProps) {
  const { f, x, q } = p;
  const { t, time } = x;
  const T = tr(x);
  const { prep } = rights(f);
  const open = f.me.inside && f.interviews.find((i) => i.id === q.pv);
  if (open) return <Sheet {...p} i={open} />;
  const done = new Set(f.interviews.filter((i) => i.status === "DONE").map((i) => i.role_code)).size;
  return (
    <Section title={t("nacat.tab.interviews")} lead={t("nacat.ivLead", { n: f.version.rules.min_roles ?? 3, m: done })}>
      {f.interviews.length ? <Table head={[t("nacat.role"), t("nacat.person"), t("nacat.when"), t("nacat.place"), t("nacat.domains"), t("nacat.status"), ...(f.me.inside ? [""] : [])]}>{f.interviews.map((i) => (
        <tr key={i.id}><td>{T(`nacat.ivRole.${i.role_code}`)}</td><td>{i.person_label}</td><td className="whitespace-nowrap">{time(i.scheduled_at)}</td><td>{i.place}</td><td>{i.domains.join(", ")}</td><td><Tag tone={toneOf(i.status)}>{T(`nacat.ivStatus.${i.status}`)}</Tag></td>
          {f.me.inside && <td><Link className="whitespace-nowrap text-[var(--blue)] underline" href={`?tab=interviews&pv=${i.id}`}>{t("nacat.ivOpen")}</Link><span className="block text-xs text-slate-500">{t("nacat.answered", { n: i.answers?.length ?? 0 })}</span></td>}</tr>
      ))}</Table> : <Empty>{t("nacat.noInterviews")}</Empty>}
      {prep && <Fold title={t("nacat.ivAdd")}><InterviewForm {...p} /></Fold>}
    </Section>
  );
}

function Sheet(p: TabProps & { i: Interview }) {
  const { f, x, q, i } = p;
  const { t, time, two } = x;
  const T = tr(x);
  const { field, prep } = rights(f);
  const write = field && i.status !== "CANCELLED";
  const inds = f.indicators.filter((n) => i.domains.includes(n.domain));
  const qs = (id: string) => f.questions.filter((k) => k.indicator_id === id);
  const said = (id: string) => i.answers?.find((a) => a.question_id === id);
  const cur = inds.find((n) => n.id === q.cb);
  const pointsAt = (id: string) => evidenceOptions(f, f.evidence.filter((e) => e.status !== "SUPERSEDED" && e.indicator_ids.includes(id)));
  const full = { id: i.id, role_code: i.role_code, person_label: i.person_label, domains: i.domains, scheduled_at: i.scheduled_at ?? "", place: i.place ?? "", interviewer: i.interviewer };
  return (
    <div className="space-y-5">
      <Link className="text-sm text-[var(--blue)] underline" href="?tab=interviews">← {t("nacat.tab.interviews")}</Link>
      <Section title={`${T(`nacat.ivRole.${i.role_code}`)} · ${i.person_label}`} lead={`${time(i.scheduled_at)} · ${i.place ?? "—"} · ${T(`nacat.ivStatus.${i.status}`)}`}>
        {i.summary && <p className="whitespace-pre-line text-sm">{i.summary}</p>}
        {prep && <Fold title={t("nacat.edit")}><InterviewForm {...p} /></Fold>}
        {write && <Fold title={t("nacat.ivDone")}><RpcForm fn="interview_save" args={{ p_round: f.round.id, p: { ...full, status: "DONE" } }} submit={t("nacat.ivDone")}><Area label={t("nacat.summary")} name="summary" value={i.summary} /></RpcForm></Fold>}
        {prep && i.status === "PLANNED" && <RpcForm ghost fn="interview_save" args={{ p_round: f.round.id, p: { ...full, status: "CANCELLED", summary: i.summary ?? "" } }} submit={t("nacat.ivStatus.CANCELLED")} confirm={`${t("nacat.ivStatus.CANCELLED")}?`} />}
        {!field && <Empty>{t("nacat.notYet")}</Empty>}
      </Section>
      <Section title={t("nacat.questionsN", { n: inds.reduce((n, k) => n + qs(k.id).length, 0) })} lead={t("nacat.domainAll")}>
        <div className="flex flex-wrap gap-2">{inds.map((n) => {
          const have = qs(n.id).filter((k) => said(k.id)).length;
          return <Link key={n.id} href={`?tab=interviews&pv=${i.id}&cb=${n.id}`} scroll={false} className={`rounded-lg border px-3 py-1.5 text-sm ${n.id === cur?.id ? "border-[var(--blue)] bg-[var(--sky)] font-semibold" : "border-slate-200"}`}>{n.code}{have > 0 && ` · ${have}/${qs(n.id).length}`}</Link>;
        })}</div>
        {cur && <>
          <p className="font-semibold">{cur.code} · {two(cur.title_vi, cur.title_en)} {cur.is_critical && <Tag tone="warn">{t("nacat.critical")}</Tag>}</p>
          <Fold title={t("nacat.rubricTitle")}><ol className="space-y-1 text-sm">{f.rubric.map((k) => <li key={k.score}><b>{k.score}.</b> {two(k.desc_vi, k.desc_en)}</li>)}</ol></Fold>
          {qs(cur.id).map((k) => {
            const a = said(k.id);
            const title = <><Tag tone="info">{T(`nacat.kinds.${k.kind}`)}</Tag> {two(k.text_vi, k.text_en)} {a && <Tag tone="good">{t("nacat.finalScore", { n: a.final_score })}</Tag>}</>;
            return <Fold key={k.id} title={title} open={!!a}>{write ? (
              <RpcForm fn="answer_save" args={{ p_interview: i.id, p: { question_id: k.id } }} submit={t("nacat.saveAnswer")}><Grid>
                <Area required label={t("nacat.answer")} name="answer" value={a?.answer} />
                <Pick required label={t("nacat.stance")} name="stance" value={a?.stance} empty="" options={["CONFIRMS", "PARTLY", "DENIES", "UNKNOWN"].map((s) => [s, T(`nacat.stances.${s}`)])} />
                <Pick required label={t("nacat.score")} name="raw_score" value={a ? String(a.raw_score) : ""} empty="" options={["0", "1", "2", "3", "4"].map((s) => [s, s])} />
                <Ticks label={t("nacat.downgrades")} name="downgrades" checked={a?.downgrades} options={f.downgrades.map((d) => [d.code, `${two(d.desc_vi, d.desc_en)} (${t("nacat.cap")} ${d.max_score})`])} />
                <Ticks label={t("nacat.linkEvidence")} name="evidence_ids" checked={a?.evidence_ids} options={pointsAt(cur.id)} />
              </Grid></RpcForm>
            ) : a ? <p className="whitespace-pre-line text-sm">{a.answer} <Tag>{T(`nacat.stances.${a.stance}`)}</Tag></p> : <Empty>{t("nacat.noAnswers")}</Empty>}</Fold>;
          })}
        </>}
      </Section>
    </div>
  );
}

/** Walkthroughs, drills, mystery checks (UC-453, 455) and serious findings (gate G3). */
export function Observations({ f, x }: TabProps) {
  const { t, day } = x;
  const T = tr(x);
  const { on, field, role, rater } = rights(f);
  const finder = (rater || role === "REVIEWER") && on("EVIDENCE", "ASSESSING", "REVIEW", "COUNCIL");
  return (
    <div className="space-y-5">
      <Section title={t("nacat.tab.observations")}>
        {f.observations.length ? f.observations.map((o) => (
          <div key={o.id} className="space-y-1 border-b border-slate-100 pb-3 text-sm last:border-0">
            <p><b>{T(`nacat.obKind.${o.kind}`)}</b> · {day(o.occurred_on)} · {codesOf(f, o.indicator_ids)} <Tag tone={toneOf(o.result === "PASS" ? "PASS" : o.result)}>{T(`nacat.obResult.${o.result}`)}</Tag></p>
            <p><b>{t("nacat.scenario")}:</b> {o.scenario}</p><p><b>{t("nacat.expected")}:</b> {o.expected}</p><p><b>{t("nacat.actual")}:</b> {o.actual}</p>
            <p className="text-slate-600">{t("nacat.loop")}: {(["detected", "remediated", "confirmed"] as const).map((k) => `${T(`nacat.${k}`)} ${o[k] ? "✓" : "–"}`).join(" · ")}</p>
          </div>
        )) : <Empty>{t("nacat.noObs")}</Empty>}
        {field && <Fold title={t("nacat.obAdd")}><RpcForm reset fn="observation_save" args={{ p_round: f.round.id }} submit={t("desk.save")}><Grid>
          <Pick required label={t("nacat.kind")} name="kind" options={["WALKTHROUGH", "DRILL", "MYSTERY"].map((k) => [k, T(`nacat.obKind.${k}`)])} />
          <Pick label={t("nacat.useCase")} name="use_case_id" empty="—" options={(f.scope.use_cases ?? []).map((u) => [u.id, `${u.code} · ${u.name}`])} />
          <Area required rows={2} label={t("nacat.scenario")} name="scenario" /><Area required rows={2} label={t("nacat.expected")} name="expected" /><Area required rows={2} label={t("nacat.actual")} name="actual" />
          <Pick required label={t("nacat.obAdd")} name="result" options={["PASS", "PARTIAL", "FAIL"].map((k) => [k, T(`nacat.obResult.${k}`)])} /><Text required type="date" label={t("nacat.date")} name="occurred_on" />
          <fieldset className="space-y-1 text-sm sm:col-span-2"><legend className="font-medium">{t("nacat.loop")}</legend><Tick name="detected" label={t("nacat.detected")} /><Tick name="remediated" label={t("nacat.remediated")} /><Tick name="confirmed" label={t("nacat.confirmed")} /></fieldset>
          <Ticks label={t("nacat.indicators")} name="indicator_ids" options={indicatorOptions(f, x)} /><Ticks label={t("nacat.linkEvidence")} name="evidence_ids" options={evidenceOptions(f)} />
        </Grid></RpcForm></Fold>}
      </Section>
      <Section title={t("nacat.findings")}>
        {f.findings.length ? f.findings.map((k) => (
          <div key={k.id} className="space-y-2 border-b border-slate-100 pb-3 text-sm last:border-0"><p><Tag tone="bad">{T(`nacat.findingKind.${k.kind}`)}</Tag> {k.kind === "SERIOUS_INCIDENT" && <Tag tone={k.is_controlled ? "good" : "warn"}>{t(k.is_controlled ? "nacat.controlled" : "nacat.uncontrolled")}</Tag>} {k.description}</p>{k.control_note && <p className="text-slate-600">{k.control_note}</p>}
            {finder && k.kind === "SERIOUS_INCIDENT" && !k.is_controlled && k.recorded_by !== f.me.email && <RpcForm fn="finding_save" args={{ p_round: f.round.id, p: { id: k.id } }} submit={t("nacat.markControlled")}><Area required rows={2} label={t("nacat.controlNote")} name="control_note" /></RpcForm>}</div>
        )) : <Empty>{t("nacat.noFindings")}</Empty>}
        {finder && <Fold title={t("nacat.findingAdd")}><RpcForm reset fn="finding_save" args={{ p_round: f.round.id }} submit={t("desk.save")}><Pick required label={t("nacat.kind")} name="kind" options={["SERIOUS_INCIDENT", "INTEGRITY", "FABRICATION"].map((k) => [k, T(`nacat.findingKind.${k}`)])} /><Area required label={t("nacat.description")} name="description" /></RpcForm></Fold>}
      </Section>
    </div>
  );
}

/** Independent rating and moderation, one indicator at a time (UC-454, 456). */
export function RatingTab({ f, x, q }: TabProps) {
  const { t, two } = x;
  const T = tr(x);
  const { on, field, role } = rights(f);
  const i = f.indicators.find((n) => n.id === q.cb);
  const fin = (id: string) => f.finals.find((k) => k.indicator_id === id);
  const names = (e: string) => f.team.find((p) => p.email === e)?.name ?? e;
  if (!i) return (
    <Section title={t("nacat.tab.rating")} lead={t("nacat.rateLead")}>
      {f.domains.map((d) => <div key={d.code} className="space-y-2"><h3 className="font-semibold">{d.code} · {x.name(d.name)}</h3><ul className="divide-y divide-slate-100 text-sm">{f.indicators.filter((n) => n.domain === d.code).map((n) => {
        const k = fin(n.id); const got = f.rated[n.id] ?? 0;
        return <li key={n.id}><Link href={`?tab=rating&cb=${n.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 hover:bg-slate-50"><span>{n.code} · {two(n.title_vi, n.title_en)} {n.is_critical && <Tag tone="warn">{t("nacat.critical")}</Tag>}</span>
          {k ? <Tag tone={toneOf(k.result)}>{T(`nacat.result.${k.result}`)}</Tag> : got >= f.raters && got > 0 ? <Tag tone="bad">{t("nacat.disagree")}</Tag> : <Tag tone={got ? "warn" : "plain"}>{t("nacat.ratedN", { n: got, m: f.raters })}</Tag>}</Link></li>;
      })}</ul></div>)}
    </Section>
  );
  const k = fin(i.id);
  const marks = f.ratings.filter((r) => r.indicator_id === i.id);
  const mine = marks.find((r) => r.email === f.me.email);
  const all = (f.rated[i.id] ?? 0) >= f.raters;
  const proof = f.evidence.filter((e) => e.indicator_ids.includes(i.id) && e.status !== "SUPERSEDED");
  const said = f.interviews.flatMap((v) => (v.answers ?? []).map((a) => ({ v, a, q: f.questions.find((z) => z.id === a.question_id) }))).filter((z) => z.q?.indicator_id === i.id);
  const seen = f.observations.filter((o) => o.indicator_ids.includes(i.id));
  const canModerate = (role === "LEAD" || role === "REVIEWER") && on("ASSESSING", "REVIEW") && all && marks.length > 0;
  const next = f.indicators[f.indicators.indexOf(i) + 1];
  return (
    <div className="space-y-5">
      <div className="flex justify-between text-sm"><Link className="text-[var(--blue)] underline" href="?tab=rating">← {t("nacat.back")}</Link>{next && <Link className="text-[var(--blue)] underline" href={`?tab=rating&cb=${next.id}`}>{next.code} →</Link>}</div>
      <Section title={`${i.code} · ${two(i.title_vi, i.title_en)}`} aside={k && <Tag tone={toneOf(k.result)}>{T(`nacat.result.${k.result}`)} · {T(`nacat.${k.basis.toLowerCase()}`)}</Tag>}>
        {k?.reason && k.basis === "MODERATED" && <p className="text-sm">{k.reason}</p>}
        {field && !k && !all && <div><h3 className="mb-2 font-semibold">{t("nacat.yourRating")}</h3><RpcForm fn="rate" args={{ p_round: f.round.id, p_indicator: i.id }} submit={t("nacat.saveRating")}><Grid>
          <Pick required label={t("nacat.tab.result")} name="p_result" value={mine?.result} empty="" options={RESULTS.filter((r) => !(r === "NOT_APPLICABLE" && i.is_critical)).map((r) => [r, T(`nacat.result.${r}`)])} /><span />
          <Ticks label={t("nacat.attrsTitle")} name="p_attrs" checked={mine?.attrs} options={ATTRS.map((a) => [a, T(`nacat.attrs.${a}`)])} /><Area required label={t("nacat.proof")} name="p_reason" value={mine?.reason} />
        </Grid></RpcForm></div>}
        {marks.length > 0 && <div className="space-y-2"><h3 className="font-semibold">{t("nacat.ratings")} <Tag>{t("nacat.ratedN", { n: f.rated[i.id] ?? 0, m: f.raters })}</Tag></h3>{marks.map((r) => <p key={r.email} className="text-sm"><b>{names(r.email)}:</b> <Tag tone={toneOf(r.result)}>{T(`nacat.result.${r.result}`)}</Tag> {r.reason}{r.attrs.length > 0 && <span className="block text-xs text-slate-500">{r.attrs.map((a) => T(`nacat.attrs.${a}`)).join(" · ")}</span>}</p>)}</div>}
        {canModerate && <Fold title={t("nacat.moderate")} open={!k}><p className="mb-3 text-sm text-slate-600">{t("nacat.moderateHelp")}</p><RpcForm fn="moderate" args={{ p_round: f.round.id, p_indicator: i.id }} submit={t("desk.save")}><Pick required label={t("nacat.tab.result")} name="p_result" value={k?.result} options={[...new Set(marks.map((r) => r.result))].map((r) => [r, T(`nacat.result.${r}`)])} /><Area required rows={2} label={t("nacat.proof")} name="p_reason" /></RpcForm>
          <div className="mt-4 border-t border-slate-100 pt-4"><RpcForm ghost fn="moderate" args={{ p_round: f.round.id, p_indicator: i.id, p_result: "REOPEN" }} submit={t("nacat.reopen")} confirm={t("nacat.reopenConfirm")}><Area required rows={2} label={t("nacat.proof")} name="p_reason" /></RpcForm></div></Fold>}
      </Section>
      <Section title={t("nacat.proofFor")}>{proof.length ? proof.map((e) => <EvidenceRow key={e.id} e={e} f={f} x={x} />) : <Empty>{t("nacat.noProof")}</Empty>}</Section>
      <Section title={t("nacat.answersFor")}>
        {said.length + seen.length === 0 && <Empty>{t("nacat.noAnswers")}</Empty>}
        {said.map(({ v, a, q: z }) => <p key={a.id} className="text-sm"><b>{T(`nacat.ivRole.${v.role_code}`)}</b> <Tag>{t("nacat.finalScore", { n: a.final_score })}</Tag> <Tag tone={a.stance === "DENIES" ? "bad" : "plain"}>{T(`nacat.stances.${a.stance}`)}</Tag><span className="block text-slate-500">{z && two(z.text_vi, z.text_en)}</span><span className="block whitespace-pre-line">{a.answer}</span></p>)}
        {seen.map((o) => <p key={o.id} className="text-sm"><b>{T(`nacat.obKind.${o.kind}`)}</b> <Tag tone={toneOf(o.result)}>{T(`nacat.obResult.${o.result}`)}</Tag><span className="block">{o.actual}</span></p>)}
      </Section>
    </div>
  );
}

/** Answers that contradict each other across roles, or the facts observed (UC-454). */
export function Conflicts({ f, x }: TabProps) {
  const { t, two } = x;
  const T = tr(x);
  const { field, role } = rights(f);
  return (
    <Section title={t("nacat.tab.conflicts")} lead={t("nacat.cfLead", { n: f.version.rules.conflict_gap ?? 2 })}>
      {f.conflicts.length ? f.conflicts.map((c) => {
        const i = f.indicators.find((n) => n.id === c.indicator_id);
        return (
          <div key={c.indicator_id} className="space-y-2 border-b border-slate-100 pb-4 text-sm last:border-0">
            <p><Link className="font-semibold text-[var(--blue)] underline" href={`?tab=rating&cb=${c.indicator_id}`}>{i?.code} · {two(i?.title_vi, i?.title_en)}</Link> <Tag tone={c.resolved ? "good" : "warn"}>{t(c.resolved ? "nacat.cfResolved" : "nacat.cfOpen")}</Tag></p>
            <p>{c.kinds.map((k) => T(`nacat.cfKinds.${k}`)).join(" · ")}</p>
            <p className="text-slate-600">{c.detail?.map((d) => `${T(`nacat.ivRole.${d.role}`)}: ${x.num(d.score)}`).join(" · ")}</p>
            {c.note && <p>{c.note}</p>}
            {field && role === "LEAD" && !c.resolved && <RpcForm fn="contradiction_resolve" args={{ p_round: f.round.id, p_indicator: c.indicator_id }} submit={t("desk.save")}><Area required rows={2} label={t("nacat.cfResolve")} name="p_note" /></RpcForm>}
          </div>
        );
      }) : <Empty>{t("nacat.cfNone")}</Empty>}
    </Section>
  );
}
