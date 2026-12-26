import Link from "next/link";
import { notFound } from "next/navigation";
import type { MessageKey } from "@/i18n/config";
import { nacatMe, nacatText, readNacat } from "@/lib/nacat/server";
import type { OrgFile, Unit, UseCase, Workforce } from "@/lib/nacat/types";
import { UUID } from "@/lib/rpc-error";
import { Fold, RpcForm } from "../../form";
import { OrgFields } from "../../org-fields";
import { Area, Empty, Grid, Pick, Section, Table, Tag, Text, Tick, toneOf } from "../../ui";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [me, x] = await Promise.all([nacatMe(`/nacat/to-chuc/${id}`), nacatText()]);
  const f = me && (await readNacat<OrgFile>("org", { p_org: id }));
  if (!f) notFound();
  const { t } = x;
  const T = (k: string) => t(k as MessageKey);
  const o = f.org;
  const edit = f.manager || f.my_role === "OWNER" || f.my_role === "CONTRIBUTOR";
  const own = f.manager || f.my_role === "OWNER";
  const work = edit ? await readNacat<Workforce>("workforce", { p_org: id }) : null;
  const opts = (g: string, keys: string[]): [string, string][] => keys.map((k) => [k, T(`nacat.${g}.${k}`)]);
  const unitForm = (u?: Unit) => (
    <RpcForm fn="unit_save" args={{ p_org: id, p: { id: u?.id ?? "" } }} submit={t("desk.save")} reset={!u}><Grid><Text required label={t("nacat.unitName")} name="name" value={u?.name} /><Text label={t("nacat.note")} name="note" value={u?.note} /></Grid><Tick name="in_scope" label={t("nacat.inScope")} checked={u?.in_scope ?? true} /></RpcForm>
  );
  const ucForm = (u?: UseCase) => (
    <RpcForm fn="use_case_save" args={{ p_org: id, p: { id: u?.id ?? "" } }} submit={t("desk.save")} reset={!u}><Grid>
      <Text required label={t("nacat.ucName")} name="name" value={u?.name} /><Pick label={t("nacat.unit")} name="unit_id" value={u?.unit_id} empty="—" options={f.units.map((n) => [n.id, n.name])} />
      <Area required rows={2} label={t("nacat.objective")} name="objective" value={u?.objective} />
      <Text required label={t("nacat.owner")} name="process_owner" value={u?.process_owner} /><Pick label={t("nacat.category")} name="category" value={u?.category ?? "OTHER"} options={opts("categories", ["INTERNAL_DATA", "DECISION_SUPPORT", "EXTERNAL", "OTHER"])} />
      <Text label={t("nacat.vendor")} name="vendor" value={u?.vendor} /><Text label={t("nacat.model")} name="model_version" value={u?.model_version} />
      <Text label={t("nacat.dataSource")} name="data_source" value={u?.data_source} /><Pick label={t("nacat.dataClass")} name="data_class" value={u?.data_class ?? "INTERNAL"} options={opts("dataClasses", ["PUBLIC", "INTERNAL", "PERSONAL", "CONFIDENTIAL"])} />
      <Pick label={t("nacat.risk")} name="risk_class" value={u?.risk_class ?? "MEDIUM"} options={opts("risks", ["LOW", "MEDIUM", "HIGH"])} /><Text label={t("nacat.approvalPoint")} name="approval_point" value={u?.approval_point} />
      <Text label={t("nacat.fallback")} name="fallback_plan" value={u?.fallback_plan} /><Text label={t("nacat.scopeReason")} name="scope_reason" value={u?.scope_reason} />
      <Tick name="is_critical" label={t("nacat.isCritical")} checked={u?.is_critical} /><Tick name="in_scope" label={t("nacat.inScope")} checked={u?.in_scope ?? true} />
    </Grid></RpcForm>
  );
  return (
    <div className="space-y-6">
      <div><Link href="/nacat/lam-viec" className="text-sm text-[var(--blue)] underline">← {t("nacat.home")}</Link>
        <h1 className="mt-2 text-2xl font-bold">{o.legal_name}</h1><p className="mt-1 text-sm text-slate-600">{o.code} · {T(`nacat.types.${o.org_type}`)} · <Tag tone={toneOf(o.status)}>{T(`nacat.orgStatus.${o.status}`)}</Tag></p>{o.status_note && <p className="mt-1 text-sm text-slate-600">{o.status_note}</p>}</div>
      {f.manager && !f.my_role && <Section title={t("nacat.decide")}>
        <RpcForm fn="org_decide" args={{ p_org: id }} submit={t("desk.save")}><Grid>
          <Pick label={t("nacat.status")} name="p_status" value={o.status === "PENDING" ? "ACTIVE" : o.status} options={[["ACTIVE", t("nacat.approve")], ["REJECTED", t("nacat.reject")], ["SUSPENDED", t("nacat.suspend")]]} />
          <Text label={t("nacat.partnerCode")} name="p_partner_code" hint={o.partner ? t("nacat.partnerNow", { name: o.partner }) : t("nacat.partnerHint")} /><Area rows={2} label={t("nacat.note")} name="p_note" /></Grid></RpcForm>
      </Section>}
      <Section title={t("nacat.profile")}>
        <p className="whitespace-pre-line text-sm"><b>{t("nacat.scopeStatement")}:</b> {o.scope_statement}</p>
        {own && <Fold title={t("nacat.edit")}><RpcForm fn="org_update" args={{ p_org: id }} submit={t("desk.save")}><Grid><OrgFields t={T} o={o} /></Grid></RpcForm></Fold>}
      </Section>
      <Section title={t("nacat.units")}>
        {f.units.map((u) => <div key={u.id} className="space-y-2 border-b border-slate-100 pb-3 text-sm last:border-0"><p><b>{u.name}</b> <Tag tone={u.in_scope ? "info" : "plain"}>{t(u.in_scope ? "nacat.inScope" : "nacat.outScope")}</Tag> {u.note && <span className="text-slate-500">{u.note}</span>}</p>{edit && <Fold title={t("nacat.edit")}>{unitForm(u)}</Fold>}</div>)}
        {edit && <Fold title={t("nacat.addUnit")}>{unitForm()}</Fold>}
      </Section>
      <Section title={t("nacat.useCases")} lead={t("nacat.useCasesLead")}>
        {f.use_cases.map((u) => <div key={u.id} className="space-y-2 border-b border-slate-100 pb-3 text-sm last:border-0">
          <p><b>{u.code} · {u.name}</b> <Tag tone={u.in_scope ? "info" : "plain"}>{t(u.in_scope ? "nacat.inScope" : "nacat.outScope")}</Tag> {u.is_critical && <Tag tone="warn">{t("nacat.critical")}</Tag>} <Tag>{t("nacat.risk")}: {T(`nacat.risks.${u.risk_class}`)}</Tag></p>
          <p className="text-slate-600">{u.objective} · {u.process_owner} · {T(`nacat.categories.${u.category}`)}{u.scope_reason && ` · ${u.scope_reason}`}</p>{edit && <Fold title={t("nacat.edit")}>{ucForm(u)}</Fold>}</div>)}
        {edit && <Fold title={t("nacat.addUseCase")} open={!f.use_cases.length}>{ucForm()}</Fold>}
      </Section>
      {own && <Section title={t("nacat.members")} lead={t("nacat.memberHint")}>
        <Table head={[t("nacat.fullName"), t("nacat.email"), t("nacat.role"), ""]}>{f.members.map((m) => <tr key={m.email}><td>{m.full_name}{m.job_title && <span className="text-slate-500"> · {m.job_title}</span>}</td><td>{m.email}</td><td>{T(`nacat.orgRole.${m.role}`)}</td><td><RpcForm ghost fn="member_save" args={{ p_org: id, p: { ...m, is_active: false } }} submit={t("nacat.remove")} /></td></tr>)}</Table>
        <Fold title={t("nacat.addMember")}><RpcForm reset fn="member_save" args={{ p_org: id }} submit={t("desk.save")}><Grid><Text required label={t("nacat.fullName")} name="full_name" /><Text required type="email" label={t("nacat.email")} name="email" /><Text label={t("nacat.jobTitle")} name="job_title" /><Pick label={t("nacat.role")} name="role" value="CONTRIBUTOR" options={opts("orgRole", ["OWNER", "CONTRIBUTOR", "VIEWER"])} /></Grid></RpcForm></Fold>
      </Section>}
      {work && <WorkforceCard w={work} x={x} />}
    </div>
  );
}

function WorkforceCard({ w, x: { t } }: { w: Workforce; x: Awaited<ReturnType<typeof nacatText>> }) {
  return (
    <Section title={t("nacat.workforce")} lead={t("nacat.workforceLead", { n: w.threshold })}>
      {!w.linked ? <Empty>{t("nacat.workforceNone")}</Empty> : !w.frameworks.length ? <Empty>{t("nacat.workforceEmpty")}</Empty> : (
        <Table head={[t("nacat.framework"), t("nacat.people"), t("nacat.level")]}>{w.frameworks.map((k) => <tr key={k.framework}><td>{k.framework}</td><td>{k.total ?? t("nacat.hidden", { n: w.threshold })}</td><td>{k.cells.map((c) => `${c.level ? `L${c.level}` : t("nacat.noLevel")}: ${c.n ?? t("nacat.hiddenCell")}`).join(" · ") || "—"}</td></tr>)}</Table>
      )}
    </Section>
  );
}
