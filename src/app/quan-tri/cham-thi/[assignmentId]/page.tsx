import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { signedImage } from "@/lib/candidate/profile";
import { ScoreForm, type Criterion } from "./score-form";
import { FreeScoreForm, type FreeItem } from "./free-score-form";
import type { Work } from "./use-draft";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { ops } from "../../ops";
import { WorkFiles } from "../../work-files";
import { CONFLICT_TYPES } from "@/lib/ops/shared";
import { aiMarkAction } from "../actions";

type Aids = {
  session_id: string; cleared: boolean; common_errors: string | null; ai_on: boolean; ai: { criteria: { code: string; level: string; reason: string }[]; overall: string } | null;
  samples: { title: string; body: string; levels: Record<string, string>; commentary: string }[];
};

type Paper = {
  kind?: "TASK" | "FREE_RESPONSE"; status?: string; seq?: number | null; component_type?: string | null; marks?: number | null;
  items?: FreeItem[];
  defense?: { scheduled_at: string | null; status: string; recording_path: string | null } | null;
  task: { title_vi?: string; title_en?: string; scenario_vi?: string; scenario_en?: string; expected_outputs?: string } | null;
  level?: string | null;
  submission: { text?: string; files?: string[]; ai_log?: string } | null;
  rubric: { criteria: Criterion[] } | null;
  part1?: { correct: number; total: number; percent: number | null; by_component?: Record<string, { correct: number; total: number }> } | null;
  ai_sandbox?: { at: string; n?: number; prompt: string; reply: string; model?: string }[] | null;
};

export default async function MarkPaper({ params }: { params: Promise<{ assignmentId: string }> }) {
  const user = await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const { assignmentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(assignmentId)) notFound();
  const { t, locale } = await getT();
  const supabase = await createUserClient();
  const [{ data, error }, workRes, aidsRes] = await Promise.all([
    supabase.rpc("app_rater_paper", { p_assignment_id: assignmentId }),
    supabase.rpc("app_rater_work", { p_assignment_id: assignmentId }),
    supabase.rpc("app_rater_aids", { p_assignment_id: assignmentId }),
  ]);
  const work = (workRes.data as Work | null) ?? { status: "ASSIGNED", draft: null, final: null, returned: null };
  if (error)
    return (
      <div className="card space-y-3">
        <p>{rpcError(t, error)}</p>
        <Link href="/quan-tri/cham-thi" className="text-sm text-[var(--brand)] underline">← {t("adm.rtTitle")}</Link>
      </div>
    );
  const p = data as Paper;
  // Null until app_161 has run on the database: the page then works as before.
  const aids = aidsRes.data as Aids | null;
  const hidden = <input type="hidden" name="id" value={assignmentId} />;
  const recuse = aids && work.status !== "COMPLETED" && (
    <Modal label={t("mr.recuse")} title={t("mr.recuse")} danger>
      <ActionForm action={ops.bind(null, "recuse")} submit={t("mr.recuse")}>
        {hidden}
        <p className="text-slate-600">{t("mr.recuseHint")}</p>
        <select name="type" className="input" aria-label={t("wk.an.type")}>{CONFLICT_TYPES.map((x) => <option key={x} value={x}>{t(`mr.ct.${x}`)}</option>)}</select>
        <textarea name="note" required minLength={10} maxLength={2000} className="input min-h-20" aria-label={t("mr.note")} placeholder={t("mr.note")} />
      </ActionForm>
    </Modal>
  );
  if (aids && !aids.cleared)
    return (
      <div className="card mx-auto max-w-xl space-y-4 text-sm">
        <h1 className="text-lg font-bold">{t("mr.gateTitle")}</h1>
        <p>{t("mr.gate")}</p>
        <ActionForm action={ops.bind(null, "noConflict")} submit={t("mr.gateOk")}>{hidden}</ActionForm>
        {recuse}
      </div>
    );
  if (p.kind === "FREE_RESPONSE")
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link href="/quan-tri/cham-thi" className="text-sm text-[var(--brand)] underline">← {t("adm.rtTitle")}</Link>
        <h1 className="text-xl font-bold">{p.level} · {t("adm.rtFree")}</h1>
        <p className="text-sm text-slate-600">{t("adm.rtFreeLead")}</p>
        <Returned work={work} title={t("mk.returnedTitle")} />
        <FreeScoreForm assignmentId={assignmentId} items={p.items ?? []} work={work} />
        {recuse}
      </div>
    );
  const recording = p.defense?.recording_path
    ? await signedImage(p.defense.recording_path.startsWith("practical-submissions/") ? p.defense.recording_path : `practical-submissions/${p.defense.recording_path}`, 1800)
    : null;
  const en = locale === "en";
  return (
    <div className="space-y-4">
      <Link href="/quan-tri/cham-thi" className="text-sm text-[var(--brand)] underline">← {t("adm.rtTitle")}</Link>
      <Returned work={work} title={t("mk.returnedTitle")} />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <article className="card space-y-2 text-sm">
            <h1 className="text-lg font-bold">{p.level}{p.seq ? ` · ${t("prac.taskN", { n: p.seq })}` : ""} · {en ? p.task?.title_en || p.task?.title_vi : p.task?.title_vi || p.task?.title_en}</h1>
            {p.marks ? <p className="text-xs text-slate-500">{p.component_type} · {t("prac.marks", { n: p.marks })}</p> : null}
            <p className="whitespace-pre-line text-slate-700">{en ? p.task?.scenario_en || p.task?.scenario_vi : p.task?.scenario_vi || p.task?.scenario_en}</p>
            {p.task?.expected_outputs && <p className="whitespace-pre-line"><b>{t("prac.expected")}:</b> {p.task.expected_outputs}</p>}
          </article>
          <article className="card space-y-2">
            <h2 className="font-semibold">{t("adm.rtSubmission")}</h2>
            <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-sm">{p.submission?.text || "—"}</pre>
            {aids && <WorkFiles sessionId={aids.session_id} seq={p.seq ?? null} files={p.submission?.files ?? []} mark={user.email ?? ""} />}
            {p.submission?.ai_log && <div className="text-sm"><p className="font-semibold">{t("adm.rtAiLog")}</p><p className="whitespace-pre-line text-slate-700">{p.submission.ai_log}</p></div>}
          </article>
          {p.defense && (
            <article className="card space-y-1 text-sm">
              <h2 className="font-semibold">{t("prac.dfTitle")}</h2>
              <p>{t("adm.rtDefenseStatus", { status: p.defense.status })}{p.defense.scheduled_at ? ` · ${new Date(p.defense.scheduled_at).toLocaleString(en ? "en-GB" : "vi-VN")}` : ""}</p>
              {recording && <a className="text-[var(--brand)] underline" href={recording} target="_blank" rel="noreferrer">{t("adm.rtRecording")}</a>}
            </article>
          )}
          {p.part1 && (
            <article className="card space-y-1 text-sm">
              <h2 className="font-semibold">{t("adm.rtPart1")}</h2>
              <p>{t("adm.rtPart1Score", { c: p.part1.correct, n: p.part1.total, pct: p.part1.percent != null ? Math.round(Number(p.part1.percent)) : "—" })}</p>
              {p.part1.by_component && <ul className="text-xs text-slate-600">{Object.entries(p.part1.by_component).map(([k, v]) => <li key={k}>{k}: {v.correct}/{v.total}</li>)}</ul>}
              <p className="text-xs text-slate-500">{t("adm.rtPart1Note")}</p>
            </article>
          )}
          {!!p.ai_sandbox?.length && (
            <article className="card space-y-2 text-sm">
              <h2 className="font-semibold">{t("adm.rtSandbox")}</h2>
              <ol className="max-h-[480px] space-y-3 overflow-auto">
                {p.ai_sandbox.map((x, i) => (
                  <li key={i} className="rounded bg-slate-50 p-2">
                    <p className="text-xs text-slate-500">#{x.n ?? i + 1} · {new Date(x.at).toLocaleTimeString(en ? "en-GB" : "vi-VN")}</p>
                    <p className="whitespace-pre-line font-medium">{x.prompt}</p>
                    <p className="mt-1 whitespace-pre-line text-slate-700">{x.reply}</p>
                  </li>
                ))}
              </ol>
            </article>
          )}
        </div>
        <div className="space-y-4">
          {recuse && <div className="px-1">{recuse}</div>}
          {aids && (aids.common_errors || aids.samples.length > 0) && (
            <section className="card space-y-3 text-sm">
              {aids.common_errors && <><h2 className="font-semibold">{t("mr.errors")}</h2><p className="whitespace-pre-line">{aids.common_errors}</p></>}
              {aids.samples.length > 0 && <h2 className="font-semibold">{t("mr.samples")}</h2>}
              {aids.samples.map((x) => (
                <details key={x.title}><summary className="cursor-pointer">{x.title}</summary>
                  <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3">{x.body}</pre>
                  <p className="mt-1">{Object.entries(x.levels).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>
                  <p className="whitespace-pre-line text-slate-600">{x.commentary}</p>
                </details>
              ))}
            </section>
          )}
          {aids?.ai_on && (
            <section className="card space-y-2 text-sm">
              <h2 className="font-semibold">{t("mr.ai")}</h2>
              {aids.ai ? <>{aids.ai.criteria.map((x) => <p key={x.code}><b>{x.code}: {x.level}</b> {x.reason}</p>)}<p>{aids.ai.overall}</p></>
                : work.status === "COMPLETED" ? <ActionForm action={aiMarkAction} submit={t("mr.aiAsk")} ghost>{hidden}</ActionForm> : <p className="text-slate-500">{t("mr.aiNote")}</p>}
            </section>
          )}
          {/* Last: it sticks to the top of the column while the work scrolls, so nothing may follow it. */}
          <ScoreForm assignmentId={assignmentId} criteria={p.rubric?.criteria ?? []} work={work} />
        </div>
      </div>
    </div>
  );
}

function Returned({ work, title }: { work: Work; title: string }) {
  if (!work.returned) return null;
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 whitespace-pre-line">{work.returned.reason}</p>
    </div>
  );
}
