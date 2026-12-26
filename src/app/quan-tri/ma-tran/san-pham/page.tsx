import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ActionForm } from "../../action-form";
import { Area, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { saveProduct, stepProduct } from "../actions";
import { BP_EDITORS } from "../shared";

type Product = { id: string; code: string; name_vi: string; name_en: string | null; populations: string[]; purpose: string; audience: string | null; result_use: string | null; parts: string[]; languages: string[]; validity_months: number | null; delivery: string | null; limits: string | null; status: string; version: number; by: string | null; approver: string | null; mine: boolean };

export default async function Products() {
  const user = await requireRole(STAFF_ROLES);
  const [{ t }, { data, error }] = await Promise.all([getT(), readRpc<Product[]>("app_product_list")]);
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const canEdit = hasAnyRole(user, BP_EDITORS), judge = hasAnyRole(user, ["PRODUCT_OWNER", "EXAM_BOARD"]), part = (x: string) => t(`acad.pr.part.${x}` as MessageKey);
  const boxes = (name: string, label: string, all: string[], on: string[] | undefined, show: (x: string) => string) => <fieldset className="flex flex-wrap gap-3 text-sm"><legend>{label} <span className="text-red-600">*</span></legend>{all.map((x) => <label key={x} className="flex gap-1"><input type="checkbox" name={name} value={x} defaultChecked={on?.includes(x)} />{show(x)}</label>)}</fieldset>;
  const form = (p?: Product) => (
    <ActionForm action={saveProduct} submit={t("desk.save")}>
      {p ? <Hidden id={p.id} /> : <Field label={t("acad.code")} name="code" required hint={t("acad.codeHint")} />}
      <Field label={t("acad.nameVi")} name="name_vi" value={p?.name_vi} required /><Field label={t("acad.nameEn")} name="name_en" value={p?.name_en} />
      {boxes("pop", t("adm.population"), ["F1", "F2", "F3", "F4", "F5", "F6"], p?.populations, (x) => x)}{boxes("part", t("acad.pr.parts"), ["THEORY", "PRACTICAL", "DEFENCE"], p?.parts, part)}{boxes("lang", t("acad.fm.lang"), ["vi", "en"], p?.languages ?? ["vi"], (x) => (x === "vi" ? "Tiếng Việt" : "English"))}
      <Area label={t("acad.pr.purpose")} name="purpose" value={p?.purpose} required /><Area label={t("acad.pr.audience")} name="audience" value={p?.audience} rows={2} /><Area label={t("acad.pr.use")} name="result_use" value={p?.result_use} rows={2} hint={t("acad.pr.useHint")} /><Area label={t("acad.pr.limits")} name="limits" value={p?.limits} rows={2} />
      <Field label={t("acad.pr.delivery")} name="delivery" value={p?.delivery} /><Field label={t("acad.pr.validity")} name="validity_months" type="number" min={1} max={120} value={p?.validity_months} />
    </ActionForm>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.pr.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.pr.lead")}</p></div>{canEdit && <Modal label={t("acad.add")} title={t("acad.pr.title")}>{form()}</Modal>}</div>
      {!data.length && <p className="card text-sm text-slate-600">{t("acad.pr.empty")}</p>}
      {data.map((p) => (
        <article key={p.id} className={`card space-y-2 text-sm ${p.status === "RETIRED" ? "opacity-50" : ""}`}>
          <p><b>{p.name_vi}</b> <span className="badge">{t(`acad.st.${p.status}` as MessageKey)}</span></p>
          <p className="text-xs text-slate-500">{p.code} · v{p.version} · {p.populations.join(", ")} · {p.parts.map(part).join(", ")} · {p.languages.join(", ")}{p.validity_months && ` · ${t("acad.pr.months", { n: p.validity_months })}`}{p.approver && ` · ${t("acad.approvedBy", { who: p.approver })}`}</p>
          <p>{p.purpose}</p>{([["acad.pr.audience", p.audience], ["acad.pr.use", p.result_use], ["acad.pr.limits", p.limits], ["acad.pr.delivery", p.delivery]] as [MessageKey, string | null][]).filter(([, v]) => v).map(([k, v]) => <p key={k}><b>{t(k)}:</b> {v}</p>)}
          <div className="flex flex-wrap gap-4">{canEdit && p.status !== "RETIRED" && <Modal label={t("acad.edit")} title={p.code}>{form(p)}</Modal>}
            {judge && p.status === "DRAFT" && !p.mine && <ActionForm action={stepProduct} submit={t("acad.to.APPROVED")} ghost><Hidden id={p.id} to="APPROVED" /></ActionForm>}{judge && p.status !== "RETIRED" && <ActionForm action={stepProduct} submit={t("acad.stopped")} ghost confirm={t("acad.pr.stopAsk")}><Hidden id={p.id} to="RETIRED" /></ActionForm>}</div>
        </article>
      ))}
    </div>
  );
}
