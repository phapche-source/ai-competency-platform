import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { doneReview, saveReview } from "../actions";

type Row = { id: string; object_type: string; title_vi: string; title_en: string | null; cadence_months: number; owner_role: string; next_due: string; last_done: string | null; active: boolean; days: number; mine: boolean; log: { on: string; result: string; note: string; by: string | null }[] };
const OWNERS = ["FRAMEWORK_OWNER", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER", "SME_REVIEWER"];

export default async function ReviewCalendar() {
  const user = await requireRole(STAFF_ROLES);
  const [{ t, locale }, { data, error }] = await Promise.all([getT(), readRpc<Row[]>("app_review_calendar")]);
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const canEdit = hasAnyRole(user, ["FRAMEWORK_OWNER", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER"]);
  const day = (d: string) => new Date(`${d}T00:00:00+07:00`).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" });
  const role = (r: string) => t(`adm.role.${r}` as MessageKey);
  const form = (r?: Row) => (
    <ActionForm action={saveReview} submit={t("desk.save")}>
      {r ? <Hidden id={r.id} /> : <Field label={t("acad.rv.what")} name="title" required />}
      <Field label={t("acad.rv.cadence")} name="cadence" type="number" min={1} max={36} value={r?.cadence_months ?? 12} required />
      <Field label={t("acad.rv.next")} name="next_due" type="date" value={r?.next_due} required />
      <Choice label={t("acad.rv.owner")} name="owner_role" value={r?.owner_role} options={OWNERS.map((o) => ({ value: o, label: role(o) }))} />
      <label className="flex gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={r?.active ?? true} /> {t("acad.rv.active")}</label>
    </ActionForm>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.rv.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.rv.lead")}</p></div>
        {canEdit && <Modal label={t("acad.add")} title={t("acad.rv.title")}>{form()}</Modal>}
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("acad.rv.what")}</th><th>{t("acad.rv.next")}</th><th>{t("acad.rv.owner")}</th><th>{t("acad.rv.last")}</th><th /></tr></thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id} className={r.active ? "" : "opacity-50"}>
                <td>{locale === "vi" ? r.title_vi : r.title_en ?? r.title_vi}<div className="text-xs text-slate-500">{t("acad.rv.every", { n: r.cadence_months })}</div></td>
                <td className="whitespace-nowrap">{day(r.next_due)}<div className={`text-xs ${r.days < 0 ? "font-semibold text-red-700" : r.days <= 30 ? "text-amber-700" : "text-slate-500"}`}>{r.days < 0 ? t("acad.rv.late", { n: -r.days }) : t("acad.rv.left", { n: r.days })}</div></td>
                <td className="text-xs">{role(r.owner_role)}</td>
                <td className="text-xs">{r.log[0] ? <>{day(r.log[0].on)} · {t(`acad.rv.${r.log[0].result}` as MessageKey)}<div className="text-slate-500">{r.log[0].by}: {r.log[0].note}</div></> : "—"}</td>
                <td className="space-y-1">
                  {r.mine && r.active && (
                    <Modal label={t("acad.rv.record")} title={r.title_vi}>
                      <ActionForm action={doneReview} submit={t("desk.save")}>
                        <Hidden id={r.id} />
                        <Choice label={t("acad.rv.result")} name="result" options={["NO_CHANGE", "CHANGE_NEEDED"].map((x) => ({ value: x, label: t(`acad.rv.${x}` as MessageKey) }))} />
                        <Area label={t("acad.note")} name="note" required />
                      </ActionForm>
                    </Modal>
                  )}
                  {canEdit && <div><Modal label={t("acad.edit")} title={r.title_vi}>{form(r)}</Modal></div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
