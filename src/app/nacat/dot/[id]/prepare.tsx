import type { Evidence } from "@/lib/nacat/types";
import { GROUPS } from "@/lib/nacat/types";
import { Fold, RpcForm } from "../../form";
import { Area, Empty, Field, Grid, Pick, Section, Table, Tag, Text, Ticks, toneOf } from "../../ui";
import { EvidenceForm } from "./evidence-form";
import { codesOf, evidenceOptions, indicatorOptions, missingText, rights, tr, type TabProps } from "./shared";

/** Next step, team, schedule and scope (UC-441, 444, 449, 456). */
export function Overview({ f, x }: TabProps) {
  const { t, day, time } = x;
  const T = tr(x);
  const { on, role } = rights(f);
  const { round: r, me } = f;
  const m = me.manager;
  const lead = role === "LEAD";
  const move = (to: string, label: string, o: { note?: boolean; ghost?: boolean; confirm?: string } = {}) => (
    <RpcForm fn="round_move" args={{ p_round: r.id, p_to: to, p_note: null }} submit={label} ghost={o.ghost} confirm={o.confirm}>{o.note && <Area required rows={2} label={t("nacat.reviewNote")} name="p_note" />}</RpcForm>
  );
  const steps = [
    on("DRAFT") && (m || lead) && move("EVIDENCE", t("nacat.lockScope"), { confirm: t("nacat.lockScopeConfirm") }),
    on("EVIDENCE") && (m || lead) && move("ASSESSING", t("nacat.toAssessing")),
    on("ASSESSING") && lead && move("REVIEW", t("nacat.toReview")),
    on("REVIEW") && role === "REVIEWER" && move("COUNCIL", t("nacat.toCouncil"), { note: true }),
    (on("REVIEW") && role === "REVIEWER") || (on("COUNCIL") && role === "COUNCIL") ? move("ASSESSING", t("nacat.sendBack"), { note: true, ghost: true }) : null,
  ].filter(Boolean);
  const canTeam = m && on("DRAFT", "EVIDENCE", "ASSESSING");
  return (
    <div className="space-y-5">
      {me.inside && <Section title={t("nacat.next")}>
        {r.review_note && <p className="rounded-lg bg-[var(--sky)] p-3 text-sm"><b>{t("nacat.reviewNote")}:</b> {r.review_note}</p>}
        {steps.length ? <div className="grid gap-4 sm:grid-cols-2">{steps.map((s, i) => <div key={i}>{s}</div>)}</div> : <Empty>{T(on("COUNCIL") && role === "COUNCIL" ? "nacat.sign" : "nacat.waitTeam")}</Empty>}
        {m && !on("CONCLUDED", "CANCELLED") && <Fold title={t("nacat.cancelRound")}><RpcForm ghost fn="round_move" args={{ p_round: r.id, p_to: "CANCELLED" }} submit={t("nacat.cancelRound")} confirm={`${t("nacat.cancelRound")}?`}><Area required rows={2} label={t("nacat.note")} name="p_note" /></RpcForm></Fold>}
      </Section>}
      <Section title={t("nacat.team")} lead={canTeam ? t("nacat.teamNeed") : undefined}>
        {f.team.length > 0 ? <Table head={[t("nacat.fullName"), t("nacat.affiliation"), t("nacat.role"), t("nacat.declareTitle"), ...(canTeam ? [""] : [])]}>{f.team.map((p, i) => (
          <tr key={i}><td>{p.name}</td><td>{p.affiliation}</td><td>{T(`nacat.teamRole.${p.role}`)}</td><td><Tag tone={p.declared ? "good" : "warn"}>{t(p.declared ? "nacat.declared" : "nacat.notDeclared")}</Tag></td>{canTeam && <td><RpcForm ghost fn="team_save" args={{ p_round: r.id, p_email: p.email, p_role: null }} submit={t("nacat.remove")} /></td>}</tr>
        ))}</Table> : <Empty>—</Empty>}
        {canTeam && <Fold title={t("nacat.addTeam")} open={!f.team.length}><RpcForm fn="team_save" args={{ p_round: r.id }} submit={t("desk.save")}><Grid>
          <Pick required label={t("nacat.fullName")} name="p_email" options={f.staff.map((s) => [s.email, `${s.name} (${s.roles.map((k) => T(`nacat.staffRole.${k}`)).join(", ")})`])} />
          <Pick required label={t("nacat.role")} name="p_role" options={["LEAD", "ASSESSOR", "REVIEWER", "COUNCIL"].map((k) => [k, T(`nacat.teamRole.${k}`)])} />
        </Grid></RpcForm></Fold>}
      </Section>
      <Section title={t("nacat.plan")}>
        <p className="text-sm">{t("nacat.evidenceDue")}: <b>{day(r.evidence_due)}</b> · {t("nacat.onsiteFrom")} <b>{day(r.onsite_from)}</b> – <b>{day(r.onsite_to)}</b></p>
        {me.inside && (m || lead) && on("DRAFT", "EVIDENCE", "ASSESSING") && <Fold title={t("nacat.edit")}><RpcForm fn="round_plan" args={{ p_round: r.id }} submit={t("desk.save")}><div className="grid gap-3 sm:grid-cols-3">
          <Text type="date" label={t("nacat.evidenceDue")} name="evidence_due" value={r.evidence_due} /><Text type="date" label={t("nacat.onsiteFrom")} name="onsite_from" value={r.onsite_from} /><Text type="date" label={t("nacat.onsiteTo")} name="onsite_to" value={r.onsite_to} /></div></RpcForm></Fold>}
      </Section>
      <Section title={t(r.scope_locked_at ? "nacat.scope" : "nacat.scopeOpen")} lead={r.scope_locked_at ? t("nacat.lockedAt", { t: time(r.scope_locked_at) }) : undefined}>
        <p className="text-sm"><b>{t("nacat.domains")}:</b> {f.domains.map((d) => `${d.code} ${x.name(d.name)}`).join(" · ")}</p>
        {f.scope.units.length > 0 && <p className="text-sm"><b>{t("nacat.units")}:</b> {f.scope.units.map((u) => `${u.name}${u.in_scope ? "" : ` (${t("nacat.outScope")})`}`).join(", ")}</p>}
        <Table head={[t("nacat.code"), t("nacat.ucName"), t("nacat.category"), t("nacat.risk"), t("nacat.scope")]}>{f.scope.use_cases?.map((u) => (
          <tr key={u.id}><td className="whitespace-nowrap">{u.code}</td><td>{u.name} {u.is_critical && <Tag tone="warn">{t("nacat.critical")}</Tag>}</td><td>{T(`nacat.categories.${u.category}`)}</td><td>{T(`nacat.risks.${u.risk_class}`)}</td><td>{t(u.in_scope ? "nacat.inScope" : "nacat.outScope")}{u.scope_reason && ` · ${u.scope_reason}`}</td></tr>
        ))}</Table>
      </Section>
    </div>
  );
}

/** Requests, completeness by E1–E5, submitting and reviewing evidence (UC-445 to 448). */
export function EvidenceTab({ f, x, q }: TabProps) {
  const { t, day } = x;
  const T = tr(x);
  const { on, writer, prep, role } = rights(f);
  const r = f.round;
  const canSend = writer && (on("EVIDENCE", "ASSESSING") || (on("CONCLUDED") && f.actions.some((a) => a.status !== "CLOSED")));
  return (
    <div className="space-y-5">
      <Section title={t("nacat.requests")} aside={prep && f.requests.length < f.domains.length ? <RpcForm ghost fn="request_pack" args={{ p_round: r.id }} submit={t("nacat.requestPack")} /> : undefined}>
        {f.requests.length ? <Table head={[t("nacat.domain"), t("nacat.description"), t("nacat.grp"), t("nacat.due"), t("nacat.status")]}>{f.requests.map((q) => (
          <tr key={q.id}><td>{q.domain_code}</td><td className="whitespace-pre-line">{q.description}</td><td>{q.groups.join(", ")}</td><td className="whitespace-nowrap">{day(q.due_date)}</td><td>{q.status === "CLOSED" ? <Tag>{t("nacat.closed")}</Tag> : prep ? <RpcForm ghost fn="request_save" args={{ p_round: r.id, p: { id: q.id } }} submit={t("nacat.close")} /> : <Tag tone="info">{t("nacat.actStatus.OPEN")}</Tag>}</td></tr>
        ))}</Table> : <Empty>{t("nacat.noRequests")}</Empty>}
        {prep && <Fold title={t("nacat.requestAdd")}><RpcForm reset fn="request_save" args={{ p_round: r.id }} submit={t("desk.save")}><Grid>
          <Pick required label={t("nacat.domain")} name="domain_code" options={f.domains.map((d) => [d.code, `${d.code} · ${x.name(d.name)}`])} /><Text type="date" label={t("nacat.due")} name="due_date" value={r.evidence_due} />
          <Area required label={t("nacat.description")} name="description" /><Ticks label={t("nacat.grp")} name="groups" options={GROUPS.map((g) => [g, `${g} · ${T(`nacat.groups.${g}`)}`])} />
        </Grid></RpcForm></Fold>}
      </Section>
      {f.compute && <Section title={t("nacat.completeness")}>
        <Table head={[t("nacat.domain"), ...GROUPS, t("nacat.status")]}>{f.compute.domains.map((d) => (
          <tr key={d.code}><td>{d.code}</td>{GROUPS.map((g) => <td key={g}>{d.groups.includes(g) ? "✓" : "–"}</td>)}<td>{d.missing.length ? <span className="text-amber-800">{t("nacat.missing", { list: missingText(d, x) })}</span> : <Tag tone="good">{t("nacat.enough")}</Tag>}</td></tr>
        ))}</Table>
      </Section>}
      {canSend && <Fold title={t("nacat.evidenceAdd")} open={!f.evidence.length || !!q.yc}>
        <EvidenceForm round={r.id} indicators={indicatorOptions(f, x)} requests={f.requests.filter((k) => k.status !== "CLOSED").map((k) => [k.id, `${k.domain_code} · ${k.description.slice(0, 80)}`])} old={evidenceOptions(f, f.evidence.filter((e) => e.status !== "SUPERSEDED" && !e.from_parent))} />
      </Fold>}
      <Section title={t("nacat.tab.evidence")}>
        {f.evidence.length ? f.evidence.map((e) => <EvidenceRow key={e.id} e={e} f={f} x={x} review={prep && !e.from_parent && e.status !== "SUPERSEDED"} security={(role === "LEAD" || f.me.manager) && e.security_status === "PENDING"} />) : <Empty>{t("nacat.noEvidence")}</Empty>}
      </Section>
    </div>
  );
}

export function EvidenceRow({ e, f, x, review, security }: { e: Evidence; f: TabProps["f"]; x: TabProps["x"]; review?: boolean; security?: boolean }) {
  const { t, day } = x;
  const T = tr(x);
  return (
    <div className="space-y-2 border-b border-slate-100 pb-4 text-sm last:border-0">
      <p><b>{e.code} · {e.title}</b> <Tag tone="info">{e.grp} {T(`nacat.groups.${e.grp}`)}</Tag> {e.is_log && <Tag>{t("nacat.log")}</Tag>} <Tag tone={toneOf(e.status)}>{T(`nacat.evStatus.${e.status}`)}</Tag> {e.security_status !== "NOT_NEEDED" && <Tag tone={toneOf(e.security_status)}>{T(`nacat.secStatus.${e.security_status}`)}</Tag>} {e.from_parent && <Tag>{t("nacat.fromParent")}</Tag>}</p>
      <p className="text-slate-600">{t("nacat.evOwner")}: {e.owner_name} · {t("nacat.evVersion")}: {e.version_label} · {t("nacat.provenance")}: {e.provenance}{(e.observed_from || e.observed_to) && ` · ${t("nacat.period")}: ${day(e.observed_from)} – ${day(e.observed_to)}`}</p>
      <p className="text-slate-600">{t("nacat.classification")}: {T(`nacat.classes.${e.classification}`)} · {t("nacat.usage")}: {e.usage_limits} · {t("nacat.indicators")}: {codesOf(f, e.indicator_ids)}</p>
      {e.redaction_note && <p className="text-slate-600">{t("nacat.redactionNote")}: {e.redaction_note}</p>}
      {e.pointer && <p><b>{t("nacat.pointer")}:</b> {e.pointer}</p>}
      {(e.review_note || e.security_note) && <p className="text-amber-800">{e.review_note ?? e.security_note}</p>}
      {e.storage_kind === "FILE" && <p className="break-all text-xs text-slate-500">{e.can_open && <a className="mr-2 text-sm text-[var(--blue)] underline" href={`/api/nacat/tep/${e.id}`} target="_blank" rel="noopener">{t("nacat.openFile")}: {e.file_name}</a>}SHA-256 {e.sha256}</p>}
      {security && <Decide yes="nacat.secOk" no="nacat.secNo" fn="evidence_security" id={e.id} x={x} />}
      {review && !["PENDING", "REFUSED"].includes(e.security_status) && <Decide yes="nacat.accept" no="nacat.returnIt" fn="evidence_review" id={e.id} x={x} />}
    </div>
  );
}

function Decide({ yes, no, fn, id, x }: { yes: string; no: string; fn: "evidence_security" | "evidence_review"; id: string; x: TabProps["x"] }) {
  const T = tr(x);
  return (
    <div className="flex flex-wrap items-end gap-3">
      <RpcForm fn={fn} args={{ p_id: id, p_ok: true, p_note: null }} submit={T(yes)} />
      <RpcForm ghost className="flex flex-wrap items-end gap-2" fn={fn} args={{ p_id: id, p_ok: false }} submit={T(no)}><Field label={T("nacat.note")}><input className="input" name="p_note" required /></Field></RpcForm>
    </div>
  );
}

/** Use cases picked for checking; the organisation learns of one only when it is announced (UC-450). */
export function Samples({ f, x }: TabProps) {
  const { t, time } = x;
  const T = tr(x);
  const { prep, field } = rights(f);
  const uc = (id: string) => f.scope.use_cases?.find((u) => u.id === id);
  const left = (f.scope.use_cases ?? []).filter((u) => u.in_scope && !f.samples.some((s) => s.use_case_id === u.id));
  return (
    <Section title={t("nacat.tab.samples")} lead={t("nacat.sampleLead")}>
      {f.samples.length ? f.samples.map((s) => (
        <div key={s.id} className="space-y-2 border-b border-slate-100 pb-4 text-sm last:border-0">
          <p><b>{uc(s.use_case_id)?.code} · {uc(s.use_case_id)?.name}</b> <Tag>{T(`nacat.method.${s.method}`)} {t("nacat.pool", { n: s.pool_size ?? 0 })}</Tag> <Tag tone={s.revealed_at ? "info" : "warn"}>{s.revealed_at ? t("nacat.revealed", { t: time(s.revealed_at) }) : t("nacat.secret")}</Tag> {s.result && <Tag tone={toneOf(s.result)}>{T(`nacat.sampleOk.${s.result}`)}</Tag>}</p>
          {s.reason && <p className="text-slate-600">{t("nacat.why")}: {s.reason}</p>}{s.result_note && <p>{s.result_note}</p>}
          {prep && !s.revealed_at && <RpcForm ghost fn="sample_reveal" args={{ p_id: s.id }} submit={t("nacat.reveal")} confirm={t("nacat.revealConfirm")} />}
          {field && s.revealed_at && <Fold title={t("nacat.sampleResult")}><RpcForm fn="sample_result" args={{ p_id: s.id }} submit={t("desk.save")}><Pick label={t("nacat.sampleResult")} name="p_result" value={s.result ?? "OK"} options={[["OK", t("nacat.sampleOk.OK")], ["ISSUE", t("nacat.sampleOk.ISSUE")]]} /><Area required label={t("nacat.seen")} name="p_note" value={s.result_note} /></RpcForm></Fold>}
        </div>
      )) : <Empty>{t("nacat.noSamples")}</Empty>}
      {prep && left.length > 0 && <div className="grid gap-4 sm:grid-cols-2">
        <RpcForm fn="sample_pick" args={{ p_round: f.round.id, p_method: "RANDOM", p_use_case: null, p_reason: null }} submit={t("nacat.pickRandom")} />
        <Fold title={t("nacat.pickExpert")}><RpcForm fn="sample_pick" args={{ p_round: f.round.id, p_method: "EXPERT" }} submit={t("desk.save")}><Pick required label={t("nacat.useCase")} name="p_use_case" options={left.map((u) => [u.id, `${u.code} · ${u.name}`])} /><Area required rows={2} label={t("nacat.why")} name="p_reason" /></RpcForm></Fold>
      </div>}
    </Section>
  );
}
