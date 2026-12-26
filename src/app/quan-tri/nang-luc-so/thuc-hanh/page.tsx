import { hasAnyRole, requireRole } from "@/lib/auth";
import { contentLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { nlsError } from "@/lib/nls/api";
import { MoveForm } from "../bank-actions";
import { pickProgram } from "../data";
import { BANK_APPROVE, BANK_AUTHOR, BANK_VIEW, type Task } from "../shared";
import { ProgramSwitch } from "../tabs";
import { TaskForm } from "./task-form";

export default async function Tasks({ searchParams }: { searchParams: Promise<{ ct?: string }> }) {
  const user = await requireRole(BANK_VIEW);
  const [q, { t, locale }] = await Promise.all([searchParams, getT()]);
  const lang = contentLang(locale);
  let picked, tasks: Task[];
  try {
    picked = await pickProgram(q.ct);
    tasks = await examCall("ap_tasks_list", { p_program: picked.program.code });
  } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  const { programs, program: p } = picked;
  const choices = { program: p.code, prefix: p.prefix, levels: p.levels ?? [], branches: p.branches ?? [], topics: p.topics ?? [] };
  const canEdit = hasAnyRole(user, BANK_AUTHOR);
  return (
    <div className="space-y-5">
      <ProgramSwitch programs={programs.map((x) => ({ code: x.code, label: x.name[lang] }))} current={p.code} />
      {canEdit && <details className="card"><summary className="cursor-pointer font-semibold">{t("nlm.taskNew")}</summary><div className="mt-3"><TaskForm key={p.code} {...choices} /></div></details>}
      {!tasks.length && <p className="card text-sm text-slate-500">{t("nlm.empty")}</p>}
      {tasks.map((x) => (
        <details key={x.id} className="card text-sm">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-500">{x.code}</span><b className="min-w-0 flex-1 basis-60">{x.title}</b>
            <span className="badge">{x.level_code}</span><span className="badge">{t(`nl.ai.${x.ai_mode}` as MessageKey)}</span><span className="badge">{t(`nlm.bs.${x.status}` as MessageKey)}</span>
          </summary>
          <div className="mt-3 space-y-3">
            {x.review_note && <p><b>{t("nlm.note")}:</b> {x.review_note}</p>}
            {canEdit && (x.status === "DRAFT" || x.status === "REJECTED") ? <TaskForm {...choices} task={x} /> : (
              <div className="space-y-2">
                <p className="whitespace-pre-line">{x.scenario}</p><p><b>{t("nlm.outputs")}:</b> {x.outputs}</p><p><b>{t("nlm.topics")}:</b> {x.topic_codes.map((c) => p.prefix + c).join(", ")}</p>
                <ul className="list-disc pl-5">{x.rubric.map((c) => <li key={c.title}>{c.title} ({c.max}){c.guide ? `: ${c.guide}` : ""}</li>)}</ul>
              </div>
            )}
            <MoveForm key={x.status} kind="task" ids={[x.id]} status={x.status} mine={x.mine} canApprove={hasAnyRole(user, BANK_APPROVE)} />
          </div>
        </details>
      ))}
    </div>
  );
}
