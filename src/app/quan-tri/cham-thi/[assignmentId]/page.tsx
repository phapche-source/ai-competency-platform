import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { signedImage } from "@/lib/candidate/profile";
import { ScoreForm, type Criterion } from "./score-form";
import { FreeScoreForm, type FreeItem } from "./free-score-form";
import type { Work } from "./use-draft";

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
  await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const { assignmentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(assignmentId)) notFound();
  const { t, locale } = await getT();
  const supabase = await createUserClient();
  const [{ data, error }, workRes] = await Promise.all([
    supabase.rpc("app_rater_paper", { p_assignment_id: assignmentId }),
    supabase.rpc("app_rater_work", { p_assignment_id: assignmentId }),
  ]);
  const work = (workRes.data as Work | null) ?? { status: "ASSIGNED", draft: null, final: null, returned: null };
  if (error) return <p className="card text-red-700">{error.message}</p>;
  const p = data as Paper;
  if (p.kind === "FREE_RESPONSE")
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link href="/quan-tri/cham-thi" className="text-sm text-[var(--brand)] underline">← {t("adm.rtTitle")}</Link>
        <h1 className="text-xl font-bold">{p.level} · {t("adm.rtFree")}</h1>
        <p className="text-sm text-slate-600">{t("adm.rtFreeLead")}</p>
        <Returned work={work} title={t("mk.returnedTitle")} />
        <FreeScoreForm assignmentId={assignmentId} items={p.items ?? []} work={work} />
      </div>
    );
  const recording = p.defense?.recording_path
    ? await signedImage(p.defense.recording_path.startsWith("practical-submissions/") ? p.defense.recording_path : `practical-submissions/${p.defense.recording_path}`, 1800)
    : null;
  const files = await Promise.all((p.submission?.files ?? []).map(async (f) => ({
    name: f.split("/").pop()?.replace(/^\d+-/, "") ?? f,
    url: await signedImage(f.startsWith("practical-submissions/") ? f : `practical-submissions/${f}`, 1800),
  })));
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
            {files.length > 0 && (
              <div className="text-sm"><p className="font-semibold">{t("adm.rtFiles")}</p>
                <ul className="list-disc pl-5">{files.map((f) => <li key={f.name}>{f.url ? <a className="text-[var(--brand)] underline" href={f.url} target="_blank" rel="noreferrer">{f.name}</a> : f.name}</li>)}</ul>
              </div>
            )}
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
        <ScoreForm assignmentId={assignmentId} criteria={p.rubric?.criteria ?? []} work={work} />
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
