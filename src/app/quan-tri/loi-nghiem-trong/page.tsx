import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { CRITICAL_VIEW, REVIEWERS } from "@/lib/ops/levels";
import { vnTime } from "@/lib/ops/dates";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import { ops } from "../ops";

type Row = { id: string; code: string; version: number; title: string; definition: string; scope: string; evidence_needed: string; reviewer_role: (typeof REVIEWERS)[number]; appeal_path: string; status: "DRAFT" | "APPROVED" | "RETIRED"; effective_from: string | null; mine: boolean; by: string | null; approver: string | null; created_at: string; approved_at: string | null };

export default async function CriticalFailures() {
  const user = await requireRole(CRITICAL_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_critical_page");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const rows = data as Row[], may = hasAnyRole(user, ["EXAM_BOARD", "PSYCHOMETRIC_LEAD", "CHIEF_RATER"]), board = hasAnyRole(user, ["EXAM_BOARD"]);
  const area = (name: string, label: string, value?: string) => <label className="block">{label}<textarea name={name} required minLength={10} maxLength={4000} defaultValue={value} className="input mt-1 min-h-20" /></label>;
  const form = (r?: Row) => (
    <ActionForm action={ops.bind(null, "criticalSave")} submit={t("wk.save")} className="mt-2 space-y-3">
      {r && <input type="hidden" name="id" value={r.id} />}
      <label className="block">{t("lv.caseCode")}<input name="code" required pattern="[A-Za-z0-9\-]{3,30}" readOnly={!!r} defaultValue={r?.code} className="input mt-1 max-w-60" /></label>
      <label className="block">{t("lv.cTitle")}<input name="title" required minLength={5} maxLength={300} defaultValue={r?.title} className="input mt-1" /></label>
      {area("definition", t("lv.cDef"), r?.definition)}{area("scope", t("lv.cScope"), r?.scope)}{area("evidence", t("lv.cEvidence"), r?.evidence_needed)}
      <label className="block">{t("lv.cReviewer")}<select name="reviewer" defaultValue={r?.reviewer_role} className="input mt-1 max-w-80">{REVIEWERS.map((x) => <option key={x} value={x}>{t(`lv.cRole.${x}`)}</option>)}</select></label>
      {area("appeal", t("lv.cAppeal"), r?.appeal_path)}
    </ActionForm>
  );
  return (
    <div className="space-y-5 text-sm">
      <div><h1 className="text-2xl font-bold">{t("lv.nav.crit")}</h1><p className="mt-1 text-slate-600">{t("lv.critLead")}</p></div>
      {may && <details className="card"><summary className="cursor-pointer font-semibold">{t("lv.new")}</summary>{form()}</details>}
      {rows.map((r) => (
        <article key={r.id} className={`card space-y-2 ${r.status === "RETIRED" ? "opacity-60" : ""}`}>
          <h2 className="text-base font-semibold"><span className="badge">{t(`lv.status.${r.status}`)}</span> {r.code} · {r.title} <span className="font-normal text-slate-500">({t("lv.version", { n: r.version })})</span></h2>
          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[170px_1fr]">
            {([["lv.cDef", r.definition], ["lv.cScope", r.scope], ["lv.cEvidence", r.evidence_needed], ["lv.cReviewer", t(`lv.cRole.${r.reviewer_role}`)], ["lv.cAppeal", r.appeal_path]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-slate-500">{t(k)}</dt><dd className="whitespace-pre-line">{v}</dd></div>)}
          </dl>
          <p className="text-xs text-slate-500">{r.by ? t("wk.by", { name: r.by, at: vnTime(locale, r.created_at) }) : t("lv.draftNote")}{r.approver && ` · ${t("lv.approve")}: ${t("wk.by", { name: r.approver, at: vnTime(locale, r.approved_at) })}`}{r.effective_from && ` · ${t("lv.inForce", { at: vnTime(locale, r.effective_from) })}`}</p>
          <div className="flex flex-wrap items-start gap-3">
            {board && r.status === "DRAFT" && !r.mine && <ActionForm action={ops.bind(null, "criticalDecide")} submit={t("lv.approve")}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="action" value="APPROVE" /></ActionForm>}
            {board && r.status !== "RETIRED" && <ActionForm action={ops.bind(null, "criticalDecide")} ghost submit={t("lv.retire")}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="action" value="RETIRE" /></ActionForm>}
          </div>
          {may && r.status !== "RETIRED" && <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("lv.edit")}</summary>{form(r)}</details>}
        </article>
      ))}
    </div>
  );
}
