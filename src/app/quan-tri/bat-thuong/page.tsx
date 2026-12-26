import { appealAction } from "@/app/phuc-khao/actions";
import { hasAnyRole, requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { INCIDENT_TYPES, INCIDENT_VIEW } from "@/lib/ops/appeals";
import { vnTime } from "@/lib/ops/dates";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import { Modal } from "../modal";
import { TwoStep } from "../two-step";

type Incident = {
  id: string; code: string; part: string; session_status: string; candidate: string | null; type: string; severity: string; status: string; opened_at: string; message: string | null; notified_at: string | null;
  reply: string | null; replied_at: string | null; proposed_status: string | null; proposed_decision: string | null; proposed_void: boolean | null; proposed_by: string | null; proposed_name: string | null;
  decision: string | null; decided_at: string | null; evidence: { type: string; text: string; at: string }[];
};
type Found = { session_id: string; code: string; part: string; level: string | null; candidate: string; status: string };
type Affected = { booking: string; candidate_code: string | null; name: string; email: string; sessions: { code: string; part: string; level: string | null; status: string }[] }[];
type Slot = { id: string; label: string; affected: Affected };
type Anomaly = { id: string; slot_label: string; description: string; action: "NOTE" | "VOID"; status: string; affected: Affected; requested_by: string; requested_name: string; requested_at: string; decided_name: string | null; decided_at: string | null };

const exams = (a: Affected) => a.reduce((n, x) => n + x.sessions.length, 0);

export default async function Anomalies({ searchParams }: { searchParams: Promise<{ q?: string; d?: string }> }) {
  const user = await requireRole(INCIDENT_VIEW);
  const [sp, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const q = (sp.q ?? "").trim().slice(0, 80);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : null;
  const canSlots = hasAnyRole(user, ["EXAM_BOARD", "EXAM_OPS", "PRODUCT_OWNER"]);
  const [cases, slots] = await Promise.all([
    supabase.rpc("app_incident_console", { p_query: q || null }),
    canSlots ? supabase.rpc("app_anomaly_console", { p_date: d }) : null,
  ]);
  const error = cases.error ?? slots?.error;
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { incidents, found } = cases.data as { incidents: Incident[]; found: Found[] | null };
  const sl = slots?.data as { slots: Slot[] | null; anomalies: Anomaly[] } | undefined;
  const board = hasAnyRole(user, ["EXAM_BOARD"]), ops = hasAnyRole(user, ["EXAM_BOARD", "EXAM_OPS"]);
  const what = <textarea name="description" required minLength={20} maxLength={4000} className="input min-h-24" placeholder={t("wk.an.what")} aria-label={t("wk.an.what")} />;
  const names = (a: Affected) => (
    <ul className="max-h-72 list-disc space-y-0.5 overflow-auto pl-5">{a.map((x) => <li key={x.booking}>{x.name} · {x.email} · {x.booking}{x.sessions.length ? `: ${x.sessions.map((s) => s.code).join(", ")}` : ""}</li>)}</ul>
  );
  return (
    <div className="space-y-5 text-sm">
      <div>
        <h1 className="text-2xl font-bold">{t("wk.an.title")}</h1>
        <p className="mt-1 text-slate-600">{t("wk.an.lead")}</p>
      </div>
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold">{t("wk.an.cases")}</h2>
          <form className="flex w-full gap-2 sm:ml-auto sm:w-auto">
            <input name="q" type="search" defaultValue={q} maxLength={80} placeholder={t("wk.an.search")} aria-label={t("wk.an.search")} className="input sm:w-72" />
            <button className="btn-ghost shrink-0">{t("desk.search")}</button>
          </form>
        </div>
        {found?.map((s) => (
          <div key={s.session_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
            <span>{s.candidate} · {t(`cx.ap.${s.part}` as MessageKey)} {s.level} · {s.code}{s.status === "voided" ? ` · ${t("wk.an.voided")}` : ""}</span>
            {s.status !== "voided" && hasAnyRole(user, ["EXAM_OPS", "EXAM_BOARD", "CHIEF_RATER", "PRODUCT_OWNER"]) && (
              <Modal label={t("wk.an.openCase")} title={`${t("wk.an.openCase")} · ${s.code}`}>
                <ActionForm action={appealAction.bind(null, "incidentOpen")} submit={t("wk.an.openCase")}>
                  <input type="hidden" name="session" value={s.session_id} />
                  <label className="block">{t("wk.an.type")}<select name="type" className="input mt-1">{INCIDENT_TYPES.map((x) => <option key={x} value={x}>{t(`wk.an.types.${x}`)}</option>)}</select></label>
                  <label className="block">{t("wk.an.severity")}<select name="severity" defaultValue="medium" className="input mt-1">{(["low", "medium", "high"] as const).map((x) => <option key={x} value={x}>{t(`wk.an.sev.${x}`)}</option>)}</select></label>
                  {what}
                </ActionForm>
              </Modal>
            )}
          </div>
        ))}
        {!incidents.length && <p className="text-slate-500">{t("wk.none")}</p>}
        {incidents.map((i) => {
          const live = !["upheld", "dismissed"].includes(i.status);
          const hidden = <input type="hidden" name="id" value={i.id} />;
          return (
            <article key={i.id} className="space-y-2 border-t border-slate-100 pt-3">
              <p><b>{i.candidate ?? "—"}</b> · {i.code} · {t(`wk.an.types.${i.type}` as MessageKey)} · {t(`wk.an.sev.${i.severity}` as MessageKey)} <span className="badge">{t(`cx.ap.ist.${i.status}` as MessageKey)}</span>{i.session_status === "voided" && <span className="badge ml-1 !bg-red-100 !text-red-800">{t("wk.an.voided")}</span>}</p>
              <ul className="list-disc pl-5">{i.evidence.map((e, n) => <li key={n} className="whitespace-pre-line">{e.text} <span className="text-xs text-slate-500">{vnTime(locale, e.at)}</span></li>)}</ul>
              {i.notified_at && <p className="text-slate-600">{t("wk.an.notified", { at: vnTime(locale, i.notified_at) })}: {i.message}</p>}
              {i.notified_at && <p className="whitespace-pre-line rounded-lg bg-slate-50 p-2">{i.reply ? <><b>{t("wk.an.reply")}:</b> {i.reply}</> : t("wk.an.noReply")}</p>}
              {i.decision && !live && <p className="whitespace-pre-line"><b>{t("cx.ap.decision")}:</b> {i.decision}</p>}
              {i.proposed_by && live && (
                <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p><b>{t(i.proposed_status === "upheld" ? "wk.an.upheld" : "wk.an.dismissed")}.</b> {i.proposed_decision} ({i.proposed_name}){i.proposed_void ? ` · ${t("wk.an.void")}` : ""}</p>
                  {board && <TwoStep id={i.id} mine={i.proposed_by === user.id} action={appealAction.bind(null, "incidentConfirm")} />}
                </div>
              )}
              {live && !i.proposed_by && (
                <div className="flex flex-wrap gap-4">
                  <Modal label={t("wk.an.addEvidence")} title={t("wk.an.addEvidence")}><ActionForm action={appealAction.bind(null, "incidentEvidence")} submit={t("wk.save")}>{hidden}<input type="hidden" name="type" value="OTHER" />{what}</ActionForm></Modal>
                  {!i.notified_at && ops && <Modal label={t("wk.an.notify")} title={t("wk.an.notify")}><ActionForm action={appealAction.bind(null, "incidentNotify")} submit={t("wk.an.notify")}>{hidden}<textarea name="message" required minLength={20} maxLength={4000} className="input min-h-24" placeholder={t("wk.an.notifyHint")} aria-label={t("wk.an.notifyHint")} /></ActionForm></Modal>}
                  {board && (
                    <Modal label={t("wk.an.propose")} title={t("wk.an.propose")}>
                      <ActionForm action={appealAction.bind(null, "incidentPropose")} submit={t("wk.an.propose")}>
                        {hidden}
                        <label className="flex gap-2"><input type="radio" name="status" value="dismissed" required />{t("wk.an.dismissed")}</label>
                        <label className="flex gap-2"><input type="radio" name="status" value="upheld" />{t("wk.an.upheld")}</label>
                        <label className="flex gap-2"><input type="checkbox" name="void" value="1" />{t("wk.an.void")}</label>
                        <textarea name="decision" required minLength={20} maxLength={4000} className="input min-h-24" placeholder={t("wk.an.decision")} aria-label={t("wk.an.decision")} />
                      </ActionForm>
                    </Modal>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>
      {sl && (
        <section className="card space-y-3">
          <h2 className="text-base font-semibold">{t("wk.an.slots")}</h2>
          <form className="flex flex-wrap items-end gap-2">
            <label>{t("wk.an.date")}<input type="date" name="d" required defaultValue={d ?? ""} className="input mt-1" /></label>
            <button className="btn-ghost">{t("wk.an.show")}</button>
          </form>
          {sl.slots && !sl.slots.length && <p className="text-slate-500">{t("wk.an.noSlot")}</p>}
          {sl.slots?.map((s) => (
            <div key={s.id} className="space-y-2 rounded-lg bg-slate-50 p-3">
              <p><b>{s.label}</b> · {t("wk.an.affected", { n: s.affected.length, m: exams(s.affected) })}</p>
              <details><summary className="cursor-pointer">{t("wk.an.list")}</summary>{names(s.affected)}</details>
              {ops && (
                <Modal label={t("wk.an.report")} title={`${t("wk.an.report")} · ${s.label}`} danger>
                  <ActionForm action={appealAction.bind(null, "anomalyRequest")} submit={t("bd.send")}>
                    <input type="hidden" name="slot" value={s.id} />
                    {(["NOTE", "VOID"] as const).map((x) => <label key={x} className="flex gap-2"><input type="radio" name="action" value={x} required />{t(`wk.an.act.${x}`)}</label>)}
                    {what}
                  </ActionForm>
                </Modal>
              )}
            </div>
          ))}
          {sl.anomalies.length > 0 && <h3 className="pt-2 font-semibold">{t("wk.an.log")}</h3>}
          {sl.anomalies.map((a) => (
            <article key={a.id} className="space-y-2 border-t border-slate-100 pt-3">
              <p><b>{a.slot_label}</b> · {t(`wk.an.act.${a.action}`)} <span className="badge">{t(a.status === "PENDING" ? "wk.an.pending" : `wk.an.${a.status}` as MessageKey)}</span></p>
              <p className="whitespace-pre-line">{a.description}</p>
              <p className="text-xs text-slate-500">{t("wk.by", { name: a.requested_name, at: vnTime(locale, a.requested_at) })}{a.decided_name ? ` → ${t("wk.by", { name: a.decided_name, at: vnTime(locale, a.decided_at) })}` : ""}</p>
              <details><summary className="cursor-pointer">{t("wk.an.affected", { n: a.affected.length, m: exams(a.affected) })}</summary>{names(a.affected)}</details>
              {a.status === "PENDING" && board && <TwoStep id={a.id} mine={a.requested_by === user.id} action={appealAction.bind(null, "anomalyConfirm")} />}
              {a.status === "CONFIRMED" && a.action === "VOID" && <p className="text-slate-600">{t("wk.an.rebook")}</p>}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
