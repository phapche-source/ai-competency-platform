import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { dateLocale, pickLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ITEM_TYPES } from "@/lib/bank/content";
import { loadFramework } from "@/lib/framework";
import { STAGES } from "@/lib/review/stages";
import { ActionForm } from "../../action-form";
import { Area, Choice, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { decideExport, requestExport } from "../actions";

type Export = { id: string; code: string; format: string; status: string; by: string | null; mine: boolean; reason: string; items: number; sensitive: number; need: number; approvals: string[]; i_approved: boolean; keys: boolean; expires: string | null; downloads: number; max: number };

export default async function Exports() {
  const user = await requireRole(STAFF_ROLES);
  const [{ t, locale }, fw, { data, error }] = await Promise.all([getT(), loadFramework(), readRpc<Export[]>("app_export_list")]);
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const ask = hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "BLUEPRINT_OWNER", "EXAM_BOARD"]), judge = hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "EXAM_BOARD", "SECURITY_REVIEWER"]);
  const all = t("desk.all");
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.xp.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.xp.lead")}</p></div>
      {ask && (
        <section className="card"><ActionForm action={requestExport} submit={t("acad.xp.ask")}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Choice label={t("adm.population")} name="f" empty={all} options={["F1", "F2", "F3", "F4", "F5", "F6"]} /><Choice label={t("acad.competency")} name="c" empty={all} options={fw.competencies.map((c) => ({ value: c.code, label: `${c.code} ${pickLang(c.name, locale)}` }))} />
            <Choice label={t("acad.status")} name="status" empty={all} options={STAGES.map((s) => ({ value: s, label: t(`adm.stage.${s}` as MessageKey) }))} /><Choice label={t("acad.bk.type")} name="type" empty={all} options={ITEM_TYPES.map((x) => ({ value: x, label: t(`acad.type.${x}` as MessageKey) }))} />
            <Choice label={t("acad.bk.part")} name="stage" empty={all} options={[{ value: "THEORY", label: t("acad.bk.theory") }, { value: "PRACTICAL", label: t("acad.bk.practical") }]} /><Choice label={t("acad.xp.format")} name="format" options={[{ value: "XLSX", label: "Excel (.xlsx)" }, { value: "CSV", label: "CSV" }, { value: "JSON", label: "JSON" }, { value: "QTI_3_0", label: "QTI 3.0 (.zip)" }]} />
          </div>
          <label className="flex gap-2 text-sm"><input type="checkbox" name="keys" /> {t("acad.xp.keys")}</label>
          <Area label={t("acad.xp.reason")} name="reason" required rows={2} />
        </ActionForm></section>
      )}
      {data.map((e) => (
        <article key={e.id} className="card space-y-2 text-sm">
          <p><b>{e.code}</b> <span className="badge">{t(`acad.xp.st.${e.status}` as MessageKey)}</span> {e.keys && <span className="badge !bg-amber-100 !text-amber-900">{t("acad.xp.withKeys")}</span>}</p>
          <p>{e.reason}</p>
          <p className="text-xs text-slate-500">{e.by} · {e.format} · {t("acad.xp.items", { n: e.items, m: e.sensitive })} · {t("acad.xp.approvals", { n: e.approvals.length, m: Math.max(1, e.need) })} {e.approvals.join(", ")}{e.expires && ` · ${t("acad.xp.until", { at: new Date(e.expires).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }), n: e.downloads, m: e.max })}`}</p>
          {e.mine && ["APPROVED", "EXPORTED"].includes(e.status) && e.downloads < e.max && <a className="btn" href={`/quan-tri/kho-cau/xuat/tep?id=${e.id}`}>{t("acad.xp.get")}</a>}
          {judge && !e.mine && !e.i_approved && e.status === "PENDING_APPROVAL" && <Modal label={t("acad.xp.decide")} title={e.code}><ActionForm action={decideExport} submit={t("desk.save")}><Hidden id={e.id} /><Choice label={t("acad.out.move")} name="to" options={["APPROVED", "REJECTED"].map((x) => ({ value: x, label: t(`acad.to.${x}` as MessageKey) }))} /><Area label={t("acad.note")} name="note" /></ActionForm></Modal>}
        </article>
      ))}
    </div>
  );
}
