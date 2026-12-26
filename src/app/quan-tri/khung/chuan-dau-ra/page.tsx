import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { pickLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { loadFramework } from "@/lib/framework";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { PAGE_SIZE, Pager, pageNumber } from "../../pager";
import { createClaim, saveOutcome, stepLevel, stepOutcomes } from "../actions";
import { FS, FW_AUTHOR, LEVELS, type Outcome } from "../shared";

const STATUSES = ["DRAFT", "SME_REVIEW", "LOCALIZATION_REVIEW", "FAIRNESS_ACCESSIBILITY_REVIEW", "APPROVAL", "APPROVED", "SUPERSEDED", "RETIRED"];
const RISKS = ["LOW", "MODERATE", "HIGH", "CRITICAL"];

export default async function Outcomes({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t, locale }, fw] = await Promise.all([searchParams, getT(), loadFramework()]);
  const page = Math.max(1, Number(sp.p) || 1);
  const args = { p_f: FS.includes(sp.f ?? "") ? sp.f : null, p_status: sp.s || null, p_level_review: sp.r || null, p_competency: sp.c || null, p_grade: Number(sp.g) || null, p_q: sp.q || null };
  const { data, error } = await readRpc<{ total: number; by_status: Record<string, number>; rows: Outcome[] }>("app_outcomes", { ...args, p_offset: (page - 1) * PAGE_SIZE });
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const author = hasAnyRole(user, FW_AUTHOR), reviewer = hasAnyRole(user, ["FRAMEWORK_OWNER", "SME_REVIEWER"]);
  const st = (s: string) => t(`acad.st.${s}` as MessageKey);
  const comps = fw.competencies.map((c) => ({ value: c.code, label: `${c.code} ${pickLang(c.name, locale)}` }));
  const claimTypes = ["KNOWLEDGE_CLAIM", "APPLICATION_CLAIM", "VERIFICATION_CLAIM", "JUDGEMENT_CLAIM", "CREATION_CLAIM", "ASSURANCE_CLAIM", "GOVERNANCE_CLAIM", "LEADERSHIP_CLAIM"];

  const editor = (o?: Outcome) => (
    <ActionForm action={saveOutcome} submit={t("desk.save")}>
      {o && <Hidden id={o.id} />}
      {o?.status === "APPROVED" && <p className="rounded bg-amber-50 p-2 text-xs text-amber-800">{t("acad.out.newVersion")}</p>}
      {!o && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Choice label={t("adm.population")} name="f" options={FS} required />
          <Choice label={t("acad.out.stage")} name="stage" empty="—" options={["PRIMARY", "LOWER_SECONDARY", "UPPER_SECONDARY"].map((s) => ({ value: s, label: t(`acad.stage.${s}` as MessageKey) }))} hint={t("acad.out.stageHint")} />
          <Choice label={t("acad.competency")} name="competency" options={comps} required className="sm:col-span-2" />
          <Field label={t("acad.grade")} name="grade" type="number" min={1} max={12} />
        </div>
      )}
      <Field label={t("acad.out.subject")} name="subject" value={o?.parts.subject} required hint={t("acad.out.subjectHint")} />
      <Field label={t("acad.out.action")} name="action" value={o?.parts.action} required hint={t("acad.out.actionHint")} />
      <Area label={t("acad.out.context")} name="context" value={o?.parts.context} required rows={2} />
      <Area label={t("acad.out.quality")} name="quality" value={o?.parts.quality} required rows={2} />
      <Area label={t("acad.out.evidence")} name="evidence" value={o?.parts.evidence} required rows={2} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Choice label={t("acad.level")} name="level" value={o?.level ?? ""} options={LEVELS.map((l) => ({ value: String(l), label: `L${l}` }))} required />
        <Choice label={t("acad.risk")} name="risk" value={o?.risk ?? "MODERATE"} options={RISKS.map((r) => ({ value: r, label: t(`acad.risks.${r}` as MessageKey) }))} />
      </div>
    </ActionForm>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.out.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.out.lead")}</p></div>
        {author && <Modal label={t("acad.out.add")} title={t("acad.out.add")}>{editor()}</Modal>}
      </div>
      <form className="card grid items-end gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Choice label={t("adm.population")} name="f" value={sp.f} empty={t("desk.all")} options={FS} />
        <Choice label={t("acad.competency")} name="c" value={sp.c} empty={t("desk.all")} options={comps} />
        <Field label={t("acad.grade")} name="g" type="number" min={1} max={12} value={sp.g} />
        <Choice label={t("acad.status")} name="s" value={sp.s} empty={t("desk.all")} options={STATUSES.map((s) => ({ value: s, label: st(s) }))} />
        <Field label={t("desk.search")} name="q" value={sp.q} maxLength={100} />
        <button className="btn justify-center">{t("desk.search")}</button>
      </form>
      <p className="text-sm text-slate-600">{t("acad.count", { n: data.total })} {Object.entries(data.by_status).map(([k, n]) => <span key={k} className="badge ml-1">{st(k)}: {n}</span>)}</p>

      <ActionForm id="bulk" action={stepOutcomes} submit={t("acad.out.apply")} className="card space-y-3">
        <div className="grid items-end gap-3 text-sm sm:grid-cols-2">
          <Choice label={t("acad.out.move")} name="to" options={["SME_REVIEW", "APPROVAL", "APPROVED", "DRAFT"].map((s) => ({ value: s, label: t(`acad.to.${s}` as MessageKey) }))} />
          <Field label={t("acad.note")} name="note" />
        </div>
      </ActionForm>
      <ul className="space-y-3">
        {data.rows.map((o) => (
          <li key={o.id} className="card flex gap-3 text-sm">
            <input form="bulk" type="checkbox" name="ids" value={o.id} aria-label={o.code} className="mt-1 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2">
              <p>{o.statement}</p>
              <p className="text-xs text-slate-500">{o.code} · {o.competency}{o.level ? ` · L${o.level}` : ""}{o.grade ? ` · ${t("acad.grade")} ${o.grade}` : ""} · v{o.version} · {t("acad.out.links", { c: o.claims, i: o.items })}</p>
              <p><span className={`badge ${o.status === "APPROVED" ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{st(o.status)}</span> <span className="badge">{t("acad.out.levelStep")}: {t(`acad.lv.${o.review_step ?? "PENDING"}` as MessageKey)}{o.proposed_level ? ` (L${o.reviewed_level ?? o.proposed_level})` : ""}</span>{o.reviewer && <span className="text-xs text-slate-500"> {o.reviewer}</span>}</p>
              <div className="flex flex-wrap gap-4">
              {author && ["DRAFT", "APPROVED"].includes(o.status) && <Modal label={o.status === "DRAFT" ? t("acad.edit") : t("acad.out.version")} title={o.code}>{editor(o)}</Modal>}
              {hasAnyRole(user, ["ITEM_AUTHOR", "FRAMEWORK_OWNER"]) && (
                <Modal label={t("acad.cl.add")} title={`${t("acad.cl.add")} · ${o.code}`}>
                  <ActionForm action={createClaim} submit={t("desk.save")}>
                    <Hidden outcome_code={o.code} target_level={o.level} source_basis="PROVISIONAL" />
                    <Choice label={t("acad.cl.type")} name="claim_type" options={claimTypes.map((c) => ({ value: c, label: t(`acad.claimType.${c}` as MessageKey) }))} />
                    <Area label={t("acad.cl.statement")} name="claim_statement" required hint={t("acad.cl.hint")} />
                  </ActionForm>
                </Modal>
              )}
              {reviewer && (
                <Modal label={t("acad.lv.title")} title={`${t("acad.lv.title")} · ${o.code}`}>
                  <p className="text-xs text-slate-600">{t("acad.lv.lead")}</p>
                  {o.review_note && <p className="rounded bg-slate-50 p-2 text-xs">{o.review_note}</p>}
                  <ActionForm action={stepLevel} submit={t("desk.save")}>
                    <Hidden id={o.id} />
                    <Choice label={t("acad.lv.step")} name="step" value={{ PENDING: "PROPOSE", NEEDS_REVISION: "PROPOSE", IN_REVIEW: "CONFIRM", REVIEWED: "APPROVE" }[o.review_step ?? "PENDING"] ?? "PROPOSE"}
                      options={["PROPOSE", "CONFIRM", "APPROVE", "RETURN"].map((s) => ({ value: s, label: t(`acad.lv.${s}` as MessageKey) }))} />
                    <Choice label={t("acad.level")} name="level" value={o.reviewed_level ?? o.proposed_level ?? o.level ?? ""} options={LEVELS.map((l) => ({ value: String(l), label: `L${l}` }))} />
                    <Area label={t("desk.reason")} name="note" />
                  </ActionForm>
                </Modal>
              )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <Pager page={pageNumber(sp.p, data.total)} total={data.total} query={sp} />
    </div>
  );
}
