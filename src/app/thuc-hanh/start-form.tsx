"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { startPracticalAction } from "./actions";

/** The system has already chosen the level from the theory score; the task is drawn at random on start. */
export function PracticalStartForm({ level, taskCount, duration }: { level: string; taskCount: number; duration: string | null }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(startPracticalAction, undefined);
  return (
    <form action={action} className="card space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-lg border border-[var(--brand)] bg-[var(--brand-soft)] px-4 py-2 text-lg font-bold">{level}</span>
        <div className="text-sm text-slate-600">
          <p>{t("prac.assignedText", { level })}</p>
          <p className="text-xs text-slate-500">{t("prac.taskDraw", { n: taskCount })}{duration ? ` · ${duration}` : ""}</p>
        </div>
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li>{t("prac.flow1")}</li><li>{t("prac.flow2")}</li><li>{t("prac.flow3")}</li><li>{t("prac.flow4")}</li>
      </ol>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" className="mt-1" required /><span>{t("prac.agree")}</span></label>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn" disabled={pending || !taskCount}>{pending ? t("prac.starting") : t("prac.start")}</button>
    </form>
  );
}
