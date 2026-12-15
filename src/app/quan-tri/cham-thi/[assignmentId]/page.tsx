import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { signedImage } from "@/lib/candidate/profile";
import { ScoreForm, type Criterion } from "./score-form";

type Paper = {
  task: { title_vi?: string; title_en?: string; scenario_vi?: string; scenario_en?: string; expected_outputs?: string; level_code?: string } | null;
  submission: { text?: string; files?: string[]; ai_log?: string } | null;
  rubric: { criteria: Criterion[] } | null;
};

export default async function MarkPaper({ params }: { params: Promise<{ assignmentId: string }> }) {
  await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const { assignmentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(assignmentId)) notFound();
  const { t, locale } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_rater_paper", { p_assignment_id: assignmentId });
  if (error) return <p className="card text-red-700">{error.message}</p>;
  const p = data as Paper;
  const files = await Promise.all((p.submission?.files ?? []).map(async (f) => ({
    name: f.split("/").pop()?.replace(/^\d+-/, "") ?? f,
    url: await signedImage(f.startsWith("practical-submissions/") ? f : `practical-submissions/${f}`, 1800),
  })));
  const en = locale === "en";
  return (
    <div className="space-y-4">
      <Link href="/quan-tri/cham-thi" className="text-sm text-[var(--brand)] underline">← {t("adm.rtTitle")}</Link>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <article className="card space-y-2 text-sm">
            <h1 className="text-lg font-bold">{p.task?.level_code} · {en ? p.task?.title_en || p.task?.title_vi : p.task?.title_vi || p.task?.title_en}</h1>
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
        </div>
        <ScoreForm assignmentId={assignmentId} criteria={p.rubric?.criteria ?? []} />
      </div>
    </div>
  );
}
