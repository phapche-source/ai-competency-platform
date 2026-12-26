import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { saveChange, stepChange } from "../actions";

type Impact = Record<"outcomes" | "claims" | "items" | "tasks" | "blueprints" | "forms_sealed" | "sessions" | "mappings" | "translations", number> & { items_by_status: Record<string, number> };
type Request = { id: string; code: string; target_type: string; target_code: string; title: string; reason: string; proposal: string; status: string; impact: Impact | null; mine: boolean; by: string | null; decider: string | null; decision_note: string | null };
const TYPES = ["FRAMEWORK", "DOMAIN", "COMPETENCY", "LEVEL", "OUTCOME", "BLUEPRINT", "RUBRIC", "ITEM", "POLICY"];
const KEYS = ["outcomes", "claims", "items", "tasks", "blueprints", "forms_sealed", "sessions", "mappings", "translations"] as const;

export default async function Changes({ searchParams }: { searchParams: Promise<{ type?: string; code?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  const type = TYPES.includes(sp.type ?? "") ? sp.type! : "COMPETENCY", code = (sp.code ?? "").trim().slice(0, 80);
  const [list, impact] = await Promise.all([readRpc<Request[]>("app_change_list"), code ? readRpc<Impact>("app_impact", { p_type: type, p_code: code }) : null]);
  if (list.error !== undefined) return <p className="card text-red-700">{list.error}</p>;
  const decider = hasAnyRole(user, ["FRAMEWORK_OWNER", "PSYCHOMETRIC_LEAD", "EXAM_BOARD", "PRODUCT_OWNER"]);
  const types = TYPES.map((x) => ({ value: x, label: t(`acad.cr.types.${x}` as MessageKey) }));
  const show = (i: Impact) => (
    <ul className="flex flex-wrap gap-2 text-xs">{KEYS.map((k) => <li key={k} className={`badge ${i[k] && (k === "forms_sealed" || k === "sessions") ? "!bg-amber-100 !text-amber-900" : ""}`}>{t(`acad.cr.im.${k}` as MessageKey)}: {i[k]}</li>)}</ul>
  );
  const next = (r: Request) => (r.status === "SUBMITTED" ? [...(r.mine ? ["WITHDRAWN"] : decider ? ["APPROVED", "REJECTED"] : [])] : r.status === "APPROVED" && decider ? ["APPLIED"] : []);
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.cr.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.cr.lead")}</p></div>
      <section className="card space-y-3">
        <h2 className="font-semibold">{t("acad.cr.impact")}</h2>
        <form className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <Choice label={t("acad.cr.what")} name="type" value={type} options={types} />
          <Field label={t("acad.cr.target")} name="code" value={code} required hint={t("acad.cr.targetHint")} />
          <button className="btn justify-center">{t("acad.cr.check")}</button>
        </form>
        {impact?.error && <p className="text-sm text-red-700">{impact.error}</p>}
        {impact?.data && show(impact.data)}
      </section>
      <section className="card"><ActionForm action={saveChange} submit={t("acad.cr.send")}>
        <h2 className="font-semibold">{t("acad.cr.new")}</h2>
        <div className="grid gap-3 sm:grid-cols-2"><Choice label={t("acad.cr.what")} name="target_type" value={type} options={types} /><Field label={t("acad.cr.target")} name="target_code" value={code} required /></div>
        <Field label={t("acad.cr.name")} name="title" required />
        <Area label={t("desk.reason")} name="reason" required />
        <Area label={t("acad.cr.proposal")} name="proposal" required />
      </ActionForm></section>
      {list.data.map((r) => (
        <article key={r.id} className="card space-y-2 text-sm">
          <p><b>{r.title}</b> <span className="badge">{t(`acad.cr.st.${r.status}` as MessageKey)}</span></p>
          <p className="text-xs text-slate-500">{r.code} · {t(`acad.cr.types.${r.target_type}` as MessageKey)} {r.target_code} · {r.by}</p>
          <p><b>{t("desk.reason")}:</b> {r.reason}</p><p><b>{t("acad.cr.proposal")}:</b> {r.proposal}</p>
          {r.impact && show(r.impact)}
          {r.decision_note && <p className="text-slate-600">{r.decider}: {r.decision_note}</p>}
          {next(r).length > 0 && (
            <Modal label={t("acad.move")} title={r.title}>
              <ActionForm action={stepChange} submit={t("desk.save")}>
                <Hidden id={r.id} />
                <Choice label={t("acad.out.move")} name="to" options={next(r).map((x) => ({ value: x, label: t(`acad.to.${x}` as MessageKey) }))} />
                <Area label={t("acad.note")} name="note" />
              </ActionForm>
            </Modal>
          )}
        </article>
      ))}
    </div>
  );
}
