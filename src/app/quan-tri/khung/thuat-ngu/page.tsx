import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field } from "../../fields";
import { Modal } from "../../modal";
import { approveTerms, saveTerm } from "../actions";
import type { MessageKey } from "@/i18n/config";

type Term = { id: string; term_key: string; category: string; label_vi: string; label_en: string | null; definition_vi: string | null; definition_en: string | null; source_ref: string | null; status: string; updated_by: string | null };
const CATEGORIES = ["concept", "domain", "level", "label", "legal", "exam"];

export default async function Glossary({ searchParams }: { searchParams: Promise<{ q?: string; c?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const { data, error } = await supabase.from("glossary_terms").select("id,term_key,category,label_vi,label_en,definition_vi,definition_en,source_ref,status,updated_by").order("category").order("term_key").limit(1000);
  if (error) return <p className="card text-red-700">{error.message}</p>;
  const q = (sp.q ?? "").toLowerCase();
  const rows = (data as Term[]).filter((r) => (!sp.c || r.category === sp.c) && (!q || Object.values(r).join(" ").toLowerCase().includes(q)));
  const canEdit = hasAnyRole(user, ["FRAMEWORK_OWNER", "LOCALIZATION_REVIEWER", "PRODUCT_OWNER"]);
  const canApprove = canEdit || hasAnyRole(user, ["PSYCHOMETRIC_LEAD"]);
  const cats = CATEGORIES.map((c) => ({ value: c, label: t(`acad.gl.cats.${c}` as MessageKey) }));
  const form = (r?: Term) => (
    <ActionForm action={saveTerm} submit={t("desk.save")}>
      {r ? <input type="hidden" name="key" value={r.term_key} /> : <Field label={t("acad.code")} name="key" required pattern="[A-Za-z0-9][A-Za-z0-9_.:\-]{1,79}" />}
      <Choice label={t("acad.gl.cat")} name="category" value={r?.category} options={cats} />
      <Field label={t("acad.gl.vi")} name="vi" value={r?.label_vi} required /><Field label={t("acad.gl.en")} name="en" value={r?.label_en} required />
      <Area label={t("acad.gl.defVi")} name="def_vi" value={r?.definition_vi} rows={2} /><Area label={t("acad.gl.defEn")} name="def_en" value={r?.definition_en} rows={2} />
      <Field label={t("acad.ext.source")} name="source" value={r?.source_ref} />
    </ActionForm>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.gl.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.gl.lead")}</p></div>
        {canEdit && <Modal label={t("acad.add")} title={t("acad.gl.title")}>{form()}</Modal>}
      </div>
      <form className="card grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"><Field label={t("desk.search")} name="q" value={sp.q} /><Choice label={t("acad.gl.cat")} name="c" value={sp.c} empty={t("desk.all")} options={cats} /><button className="btn justify-center">{t("desk.search")}</button></form>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr>{canApprove && <th />}<th>{t("acad.gl.vi")}</th><th>{t("acad.gl.en")}</th><th>{t("acad.status")}</th>{canEdit && <th />}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {canApprove && <td>{r.status !== "APPROVED" && r.updated_by !== user.id && <input form="terms" type="checkbox" name="ids" value={r.id} aria-label={r.label_vi} />}</td>}
                <td><b>{r.label_vi}</b><div className="text-xs text-slate-600">{r.definition_vi}</div></td>
                <td>{r.label_en}<div className="text-xs text-slate-600">{r.definition_en}</div></td>
                <td><span className={`badge ${r.status === "APPROVED" ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(`acad.st.${r.status}` as MessageKey)}</span></td>
                {canEdit && <td><Modal label={t("acad.edit")} title={r.label_vi}>{form(r)}</Modal></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canApprove && <ActionForm id="terms" action={approveTerms} submit={t("acad.gl.approve")}><p className="text-xs text-slate-500">{t("acad.gl.approveHint")}</p></ActionForm>}
    </div>
  );
}
