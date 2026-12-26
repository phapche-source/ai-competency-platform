import Link from "next/link";
import { notFound } from "next/navigation";
import { appealAction } from "@/app/phuc-khao/actions";
import { hasAnyRole, requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { APPEAL_VIEW } from "@/lib/ops/appeals";
import { vnTime } from "@/lib/ops/dates";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { TwoStep } from "../../two-step";
import type { Appeal, AppealDetail } from "../shared";

export default async function AppealPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(APPEAL_VIEW);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const [list, one] = await Promise.all([supabase.rpc("app_appeal_console"), supabase.rpc("app_appeal_detail", { p_appeal_id: id })]);
  const error = list.error ?? one.error;
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const a = (list.data as { appeals: Appeal[] }).appeals.find((x) => x.id === id);
  if (!a) notFound();
  const d = one.data as AppealDetail;
  const s = d.snapshot;
  const board = hasAnyRole(user, ["EXAM_BOARD"]);
  const isOpen = ["SUBMITTED", "UNDER_REVIEW"].includes(a.status);
  const hidden = <input type="hidden" name="id" value={a.id} />;
  return (
    <div className="space-y-5 text-sm">
      <Link href="/quan-tri/phuc-khao" className="text-[var(--brand)] underline">{t("wk.back")}</Link>
      <h1 className="text-2xl font-bold">{t("wk.ap.title")} · {a.code}</h1>
      <section className="card space-y-2">
        <p><b>{t(`cx.ap.${a.part}` as MessageKey)} {a.level}</b>{a.candidate ? ` · ${a.candidate}` : ""} <span className="badge ml-1">{t(`cx.ap.st.${a.status}` as MessageKey)}</span></p>
        <p className="font-medium">{t("wk.ap.reason")}</p>
        <p className="whitespace-pre-line">{a.reason}</p>
        {!a.received_at && isOpen && hasAnyRole(user, ["EXAM_OPS", "EXAM_BOARD"]) && <ActionForm action={appealAction.bind(null, "receive")} submit={t("wk.ap.receive")}>{hidden}</ActionForm>}
      </section>
      {s && (
        <section className="card space-y-2">
          <h2 className="text-base font-semibold">{t("wk.ap.evidence")}</h2>
          <p className="text-xs text-slate-500">{t("wk.ap.received", { at: vnTime(locale, a.received_at) })} · {t("wk.ap.hash")}: <span className="break-all font-mono">{a.hash}</span></p>
          {!d.hash_ok && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{t("wk.ap.hashBad")}</p>}
          {s.decision && <p>{t("wk.ap.score")}: <b>{s.decision.total_score}/{s.decision.max_total}</b>{s.decision.awarded_level ? ` · L${s.decision.awarded_level}` : ""}</p>}
          {s.ratings.map((r, i) => <p key={i}>{t("wk.ap.rater", { n: r.pass })}: {r.summary?.percent != null ? `${r.summary.percent}%` : "—"}{r.critical ? ` · ${t("adm.dcCriticalFail")}` : ""} <span className="text-xs text-slate-500">{vnTime(locale, r.completed_at)}</span></p>)}
          <p>{t("wk.ap.answers", { n: s.responses.length })}</p>
          {d.rescore && s.decision && <p className={d.rescore.raw !== s.decision.total_score ? "font-semibold text-amber-800" : ""}>{t("wk.ap.rescore", { a: d.rescore.raw, t: d.rescore.total, b: s.decision.total_score })}</p>}
          {s.submissions.map((x) => (
            <details key={x.seq}><summary className="cursor-pointer">{t("prac.taskN", { n: x.seq })} · {t("wk.ap.files", { n: x.files?.length ?? 0 })}</summary>
              <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3">{x.text || "—"}</pre>
            </details>
          ))}
        </section>
      )}
      {isOpen && a.received_at && hasAnyRole(user, ["EXAM_BOARD", "EXAM_OPS", "CHIEF_RATER"]) && !a.proposed_by && (
        <section className="card space-y-3">
          <h2 className="text-base font-semibold">{t("wk.ap.assign")}</h2>
          <p className="text-slate-500">{t("wk.ap.assignHint")}</p>
          <ActionForm action={appealAction.bind(null, "assign")} submit={t("wk.ap.assign")}>
            {hidden}
            <select name="user" required defaultValue={a.reviewer ?? ""} className="input" aria-label={t("wk.ap.pick")}>
              <option value="" disabled>{t("wk.ap.pick")}</option>
              {d.reviewers.map((r) => <option key={r.user_id} value={r.user_id}>{r.name}</option>)}
            </select>
          </ActionForm>
        </section>
      )}
      {a.reviewer && (
        <section className="card space-y-3">
          <h2 className="text-base font-semibold">{t("wk.ap.opinion")} · {a.reviewer_name}</h2>
          {a.opinion && <p className="whitespace-pre-line"><b>{t(`wk.ap.rec.${a.recommendation}` as MessageKey)}.</b> {a.opinion}</p>}
          {a.reviewer === user.id && a.status === "UNDER_REVIEW" && !a.proposed_by && (
            <ActionForm action={appealAction.bind(null, "opinion")} submit={t("wk.ap.saveOpinion")}>
              {hidden}
              <textarea name="opinion" required minLength={20} maxLength={8000} defaultValue={a.opinion ?? ""} className="input min-h-28" placeholder={t("wk.ap.opinionHint")} aria-label={t("wk.ap.opinionHint")} />
              <fieldset className="space-y-1">{(["UPHOLD", "OVERTURN", "REJECT"] as const).map((r) => <label key={r} className="flex gap-2"><input type="radio" name="recommendation" required value={r} defaultChecked={a.recommendation === r} />{t(`wk.ap.rec.${r}`)}</label>)}</fieldset>
              <label className="flex gap-2"><input type="checkbox" name="independent" value="1" required />{t("wk.ap.independent")}</label>
            </ActionForm>
          )}
        </section>
      )}
      {a.status === "UNDER_REVIEW" && a.opinion && (
        <section className="card space-y-3">
          <h2 className="text-base font-semibold">{t(a.proposed_by ? "wk.ap.proposed" : "wk.ap.propose")}</h2>
          {!board && <p className="text-slate-500">{t("wk.ap.only")}</p>}
          {a.proposed_by && <p className="whitespace-pre-line"><b>{t(`cx.ap.out.${a.proposed_outcome}` as MessageKey)}.</b> {a.proposed_notes} <span className="text-xs text-slate-500">({a.proposed_name})</span></p>}
          {board && a.proposed_by && <TwoStep id={a.id} mine={a.proposed_by === user.id} action={appealAction.bind(null, "confirm")} />}
          {board && !a.proposed_by && (
            <ActionForm action={appealAction.bind(null, "propose")} submit={t("wk.ap.propose")}>
              {hidden}
              <fieldset className="space-y-1">
                <label className="flex gap-2"><input type="radio" name="outcome" required value="UPHELD_ORIGINAL" />{t("cx.ap.out.UPHELD_ORIGINAL")}</label>
                <label className="flex gap-2"><input type="radio" name="outcome" value="OVERTURNED" />{t(a.type === "INTEGRITY" ? "wk.ap.overturnCase" : a.part === "THEORY" ? "wk.ap.overturnTheory" : "wk.ap.overturnPractical")}</label>
                <label className="flex gap-2"><input type="radio" name="outcome" value="REJECTED" />{t("cx.ap.out.REJECTED")}</label>
              </fieldset>
              <textarea name="notes" required minLength={20} maxLength={4000} className="input min-h-24" placeholder={t("wk.ap.notes")} aria-label={t("wk.ap.notes")} />
            </ActionForm>
          )}
        </section>
      )}
      {a.outcome && (
        <section className="card space-y-1">
          <p><b>{t(`cx.ap.out.${a.outcome}` as MessageKey)}.</b> <span className="whitespace-pre-line">{a.notes}</span></p>
          {a.change && <p className="text-emerald-700">{t(`wk.ap.change.${a.change.kind}` as MessageKey)}{a.change.after != null ? ` ${a.change.before} → ${a.change.after}` : ""}</p>}
        </section>
      )}
      <section className="card space-y-1">
        <h2 className="text-base font-semibold">{t("wk.ap.history")}</h2>
        {d.events.map((e, i) => <p key={i}>{vnTime(locale, e.at)} · {t(`wk.ap.ev.${e.type}` as MessageKey)}{e.by ? ` · ${e.by}` : ""}</p>)}
      </section>
    </div>
  );
}
