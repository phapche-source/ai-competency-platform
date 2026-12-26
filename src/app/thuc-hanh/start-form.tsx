"use client";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import { SlowNote } from "@/components/slow-note";
import { startPracticalAction } from "./actions";

type Level = { code: string; tasks: number; minutes: number | null };

/**
 * The system proposes the highest level the theory score allows (Blueprint §5); the candidate may
 * pick a lower eligible level. The task itself is drawn at random on start.
 */
export function PracticalStartForm({ proposed, levels }: { proposed: string; levels: Level[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(startPracticalAction, undefined);
  const [level, setLevel] = useState(proposed);
  const cur = levels.find((l) => l.code === level);
  return (
    <form action={action} className="card space-y-4">
      <p className="text-sm text-slate-600">{t("prac.assignedText", { level: proposed })}</p>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-semibold">{t("prac.chooseLower")}</legend>
        {levels.map((l) => (
          <label key={l.code} className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold ${l.code === level ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-300"} ${!l.tasks ? "opacity-40" : ""}`}>
            <input type="radio" name="level" value={l.code} checked={l.code === level} disabled={!l.tasks} onChange={() => setLevel(l.code)} className="sr-only" />
            {l.code}{l.code === proposed ? ` · ${t("prac.proposed")}` : ""}
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-slate-500">{t("prac.taskDraw", { n: cur?.tasks ?? 0 })}{cur?.minutes ? ` · ${t("prac.totalTime", { n: cur.minutes })}` : ""}</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li>{t("prac.flow1")}</li><li>{t("prac.flow2")}</li><li>{t("prac.flow3")}</li><li>{t("prac.flow4")}</li>
      </ol>
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{t("prac.noAutoLower")}</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" className="mt-1" required /><span>{t("prac.agree")}</span></label>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn" disabled={pending || !cur?.tasks}>{pending ? t("prac.starting") : t("prac.start")}</button>
      <SlowNote active={pending}>{t("room.queue")}</SlowNote>
    </form>
  );
}
