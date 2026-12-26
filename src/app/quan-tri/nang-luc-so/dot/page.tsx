import { hasAnyRole, requireRole } from "@/lib/auth";
import { contentLang, dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { nlsError } from "@/lib/nls/api";
import { KINDS } from "@/lib/nls/types";
import { ActionForm } from "../../action-form";
import { addKeyAction, importRosterAction, keyOffAction, saveEventAction } from "../actions";
import { ImportFile } from "../import-file";
import { EVENT_EDIT, EVENT_VIEW, VNEID_ROLES, type ApiKey, type ExamEvent } from "../shared";

const PROGRAMS = [{ code: "DCA-L", name: { vi: "Người học (TT02/2025)", en: "Learners (Circular 02/2025)" } }, { code: "DCA-T", name: { vi: "Giáo viên, cán bộ quản lý (TT18/2026)", en: "Teachers and managers (Circular 18/2026)" } }];
/** Time in the database to a datetime-local value, in Vietnam time. */
const local = (d: string) => new Date(new Date(d).getTime() + 7 * 3600_000).toISOString().slice(0, 16);

export default async function Events() {
  const user = await requireRole(EVENT_VIEW);
  const { t, locale } = await getT();
  const lang = contentLang(locale);
  let data: { events: ExamEvent[]; keys: ApiKey[] };
  try { data = await examCall("ap_events_list", {}); } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  const canEdit = hasAnyRole(user, EVENT_EDIT);
  const time = (d: string) => new Date(d).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
  return (
    <div className="space-y-5 text-sm">
      {canEdit && (
        <details className="card"><summary className="cursor-pointer text-base font-semibold">{t("nlm.evNew")}</summary>
          <ActionForm action={saveEventAction} submit={t("nlm.evCreate")} className="mt-3 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label>{t("nl.program")}<select name="program" className="input mt-1">{PROGRAMS.map((p) => <option key={p.code} value={p.code}>{p.name[lang]}</option>)}</select></label>
              <label>{t("nlm.kind")}<select name="kind" className="input mt-1">{KINDS.map((k) => <option key={k} value={k}>{t(`nl.kind.${k}` as MessageKey)}</option>)}</select></label>
              <Fields t={t} />
            </div>
          </ActionForm>
        </details>
      )}
      {!data.events.length && <p className="card text-slate-500">{t("nlm.empty")}</p>}
      {data.events.map((e) => (
        <section key={e.id} className="card space-y-3">
          <div className="flex flex-wrap items-center gap-2"><b className="min-w-0 flex-1 basis-60 text-base">{e.name}</b><span className="font-mono text-xs">{e.code}</span><span className="badge">{e.program}</span><span className="badge">{t(`nl.kind.${e.kind}` as MessageKey)}</span>
            <span className={`badge ${e.status === "OPEN" ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(`nlm.es.${e.status}` as MessageKey)}</span></div>
          <p className="text-slate-600">{[e.org_name, e.province, `${time(e.starts_at)} – ${time(e.ends_at)}`].filter(Boolean).join(" · ")}</p>
          <p>{t("nlm.evCounts", { n: e.roster, s: e.started, d: e.done })}</p>
          {canEdit && (
            <div className="space-y-3">
              {e.status === "OPEN" && <details><summary className="cursor-pointer font-medium">{t("nlm.roster")}</summary><p className="my-2 text-slate-600">{t("nlm.rosterLead")}</p>
                <ImportFile action={importRosterAction} hidden={{ event: e.id }} template="/quan-tri/nang-luc-so/mau/danh-sach" partial /></details>}
              <details><summary className="cursor-pointer font-medium">{t("nlm.config")}</summary>
                <ActionForm action={saveEventAction} submit={t("desk.save")} className="mt-3 space-y-4">
                  <input type="hidden" name="id" value={e.id} />
                  <div className="grid gap-4 sm:grid-cols-2"><Fields t={t} e={e} />
                    <label>{t("nlm.status")}<select name="status" className="input mt-1" defaultValue={e.status}>{["OPEN", "CLOSED"].map((s) => <option key={s} value={s}>{t(`nlm.es.${s}` as MessageKey)}</option>)}</select></label></div>
                </ActionForm>
              </details>
            </div>
          )}
        </section>
      ))}
      {hasAnyRole(user, VNEID_ROLES) && (
        <section className="card space-y-3">
          <h2 className="text-base font-semibold">{t("nlm.api")}</h2><p className="text-slate-600">{t("nlm.apiLead")}</p>
          <p className="font-mono text-xs">POST /api/ket-noi/danh-sach</p>
          <ul className="divide-y divide-slate-100">{data.keys.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center gap-3 py-2"><b className="flex-1">{k.org}</b><span className="font-mono text-xs">…{k.last4}</span><span className="text-slate-500">{k.last_used_at ? t("nlm.apiUsed", { at: time(k.last_used_at) }) : t("nlm.apiNever")}</span>
              {k.active ? <ActionForm action={keyOffAction} submit={t("nlm.apiOff")} ghost confirm={`${t("nlm.apiOff")}?`}><input type="hidden" name="id" value={k.id} /></ActionForm> : <span className="badge">{t("nlm.apiDisabled")}</span>}</li>
          ))}</ul>
          <ActionForm action={addKeyAction} submit={t("nlm.apiAdd")} ghost className="space-y-2 break-all"><label className="block">{t("nlm.org")}<input name="org" required minLength={3} className="input mt-1" /></label></ActionForm>
        </section>
      )}
    </div>
  );
}

function Fields({ t, e }: { t: (k: MessageKey) => string; e?: ExamEvent }) {
  return (
    <>
      <label>{t("nlm.evName")}<input name="name" required minLength={3} className="input mt-1" defaultValue={e?.name} /></label>
      <label>{t("nlm.org")}<input name="org" className="input mt-1" defaultValue={e?.org_name ?? ""} /></label>
      <label>{t("nlm.province")}<input name="province" className="input mt-1" defaultValue={e?.province ?? ""} /></label>
      <label>{t("nlm.from")}<input name="starts_at" type="datetime-local" required className="input mt-1" defaultValue={e && local(e.starts_at)} /></label>
      <label>{t("nlm.to")}<input name="ends_at" type="datetime-local" required className="input mt-1" defaultValue={e && local(e.ends_at)} /></label>
    </>
  );
}
