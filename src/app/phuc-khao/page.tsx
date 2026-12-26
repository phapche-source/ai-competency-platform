import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { vnDate, vnTime } from "@/lib/ops/dates";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../quan-tri/action-form";
import { appealAction } from "./actions";

export async function generateMetadata() {
  return { title: `${(await getT()).t("cx.ap.title")} · V-THRIVE` };
}

type Mine = {
  window_days: number; min_reason: number;
  sessions: { session_id: string; code: string; part: string; level: string | null; population: string; decided_at: string; deadline: string; open: boolean; used: boolean }[];
  appeals: { id: string; type: string; code: string | null; part: string | null; level: string | null; reason: string; submitted_at: string; status: string; received: boolean; outcome: string | null; notes: string | null; decided_at: string | null }[];
  incidents: { id: string; code: string; message: string | null; notified_at: string; reply: string | null; status: string; decision: string | null; can_appeal: boolean }[];
  voided: { code: string; part: string; level: string | null; reason: string | null }[];
};

export default async function Appeals() {
  if (!(await getSessionUser())) redirect("/dang-nhap?next=/phuc-khao");
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_appeal_mine");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const m = data as Mine;
  const exam = (x: { code: string | null; part: string | null; level: string | null }) => `${t(`cx.ap.${x.part}` as MessageKey)}${x.level ? ` ${x.level}` : ""} · ${x.code}`;
  const reasonBox = <textarea name="reason" required minLength={m.min_reason} maxLength={4000} className="input min-h-28" placeholder={t("cx.ap.reason", { n: m.min_reason })} aria-label={t("cx.ap.reason", { n: m.min_reason })} />;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("cx.ap.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("cx.ap.lead", { n: m.window_days })}</p>
      </div>
      {m.incidents.length > 0 && (
        <section className="card space-y-4 text-sm">
          <h2 className="text-base font-semibold">{t("cx.ap.cases")}</h2>
          {m.incidents.map((i) => (
            <div key={i.id} className="space-y-2 border-t border-slate-100 pt-3">
              <p className="font-medium">{i.code} <span className="badge ml-1">{t(`cx.ap.ist.${i.status}` as MessageKey)}</span></p>
              <p className="whitespace-pre-line">{i.message}</p>
              <p className="text-xs text-slate-500">{vnTime(locale, i.notified_at)}</p>
              {i.reply && <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3"><b>{t("cx.ap.yourReply")}:</b> {i.reply}</p>}
              {i.decision && <p className="whitespace-pre-line"><b>{t("cx.ap.decision")}:</b> {i.decision}</p>}
              {!i.reply && !i.decision && (
                <ActionForm action={appealAction.bind(null, "reply")} submit={t("cx.ap.replySend")}>
                  <input type="hidden" name="id" value={i.id} />
                  <p className="text-xs text-slate-500">{t("cx.ap.replyHint")}</p>
                  <textarea name="text" required minLength={10} maxLength={4000} className="input min-h-24" placeholder={t("cx.ap.reply")} aria-label={t("cx.ap.reply")} />
                </ActionForm>
              )}
              {i.can_appeal && (
                <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("cx.ap.appealCase")}</summary>
                  <ActionForm action={appealAction.bind(null, "submit")} submit={t("cx.ap.send")} className="mt-3 space-y-3"><input type="hidden" name="incident" value={i.id} />{reasonBox}</ActionForm>
                </details>
              )}
            </div>
          ))}
        </section>
      )}
      <section className="card space-y-3 text-sm">
        <h2 className="text-base font-semibold">{t("cx.ap.can")}</h2>
        {!m.sessions.length && <p className="text-slate-500">{t("cx.ap.none")}</p>}
        {m.sessions.map((s) => (
          <div key={s.session_id} className="space-y-2 border-t border-slate-100 pt-3">
            <p className="font-medium">{s.population} · {exam(s)}</p>
            <p className="text-xs text-slate-500">{t("cx.ap.until", { d: vnDate(locale, s.deadline) })}</p>
            {s.open || s.used ? <p className="text-slate-600">{t(s.open ? "cx.ap.open" : "cx.ap.used")}</p> : (
              <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("cx.ap.write")}</summary>
                <ActionForm action={appealAction.bind(null, "submit")} submit={t("cx.ap.send")} className="mt-3 space-y-3"><input type="hidden" name="session" value={s.session_id} />{reasonBox}</ActionForm>
              </details>
            )}
          </div>
        ))}
      </section>
      {m.appeals.length > 0 && (
        <section className="card space-y-3 text-sm">
          <h2 className="text-base font-semibold">{t("cx.ap.mine")}</h2>
          {m.appeals.map((a) => (
            <div key={a.id} className="space-y-1 border-t border-slate-100 pt-3">
              <p className="font-medium">{exam(a)} <span className="badge ml-1">{t(`cx.ap.st.${a.status === "SUBMITTED" && a.received ? "RECEIVED" : a.status}` as MessageKey)}</span></p>
              <p className="whitespace-pre-line text-slate-600">{a.reason}</p>
              <p className="text-xs text-slate-500">{vnTime(locale, a.submitted_at)}</p>
              {a.outcome && <p><b>{t(`cx.ap.out.${a.outcome}` as MessageKey)}.</b> <span className="whitespace-pre-line">{a.notes}</span></p>}
              {["SUBMITTED", "UNDER_REVIEW"].includes(a.status) && (
                <ActionForm action={appealAction.bind(null, "withdraw")} ghost submit={t("cx.ap.withdraw")} confirm={t("cx.ap.withdrawAsk")}><input type="hidden" name="id" value={a.id} /></ActionForm>
              )}
            </div>
          ))}
        </section>
      )}
      {m.voided.length > 0 && (
        <section className="card space-y-2 text-sm">
          <h2 className="text-base font-semibold">{t("cx.ap.voided")}</h2>
          {m.voided.map((v) => <p key={v.code}><b>{exam(v)}</b>: {v.reason}</p>)}
        </section>
      )}
    </div>
  );
}
