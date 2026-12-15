"use client";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import { startPracticalAction } from "./actions";

type Task = { id: string; level: string; code: string; title: string; duration: string | null };

export function PracticalStartForm({ levels, tasks }: { levels: string[]; tasks: Task[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(startPracticalAction, undefined);
  const [level, setLevel] = useState(levels[levels.length - 1] ?? "");
  const forLevel = tasks.filter((x) => x.level === level);
  return (
    <form action={action} className="space-y-5">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-semibold">{t("prac.chooseLevel")}</legend>
        {levels.map((l) => (
          <label key={l} className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold ${l === level ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-300"}`}>
            <input type="radio" name="level" value={l} checked={l === level} onChange={() => setLevel(l)} className="sr-only" />{l}
          </label>
        ))}
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">{t("prac.chooseTask")}</legend>
        {!forLevel.length && <p className="text-sm text-slate-500">{t("prac.noTasks")}</p>}
        {forLevel.map((x, i) => (
          <label key={x.id} className="card flex cursor-pointer gap-3 has-[:checked]:border-[var(--brand)] has-[:checked]:bg-[var(--brand-soft)]">
            <input type="radio" name="task" value={x.id} defaultChecked={i === 0} className="mt-1" required />
            <span><span className="font-medium">{x.title}</span><span className="block text-xs text-slate-500">{x.code}{x.duration ? ` · ${x.duration}` : ""}</span></span>
          </label>
        ))}
      </fieldset>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" className="mt-1" required /><span>{t("prac.agree")}</span></label>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn" disabled={pending || !forLevel.length}>{pending ? t("prac.starting") : t("prac.start")}</button>
    </form>
  );
}
