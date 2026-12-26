"use client";
import { useState } from "react";
import { contentLang, type MessageKey } from "@/i18n/config";
import { useT } from "@/i18n/client";
import { AI_MODES, type Branch, type Level, type Topic } from "@/lib/nls/types";
import { ActionForm } from "../../action-form";
import { saveTaskAction } from "../actions";
import type { Task } from "../shared";

export function TaskForm({ program, prefix, levels, branches, topics, task }: { program: string; prefix: string; levels: Level[]; branches: Branch[]; topics: Topic[]; task?: Task }) {
  const { t, locale } = useT();
  const lang = contentLang(locale);
  const [rows, setRows] = useState(task?.rubric.length ?? 3);
  return (
    <ActionForm action={saveTaskAction} submit={t("nlm.save")} className="space-y-4 text-sm">
      <input type="hidden" name="program" value={program} />{task && <input type="hidden" name="id" value={task.id} />}
      <label className="block">{t("nlm.taskTitle")}<input name="title" required minLength={5} maxLength={300} className="input mt-1" defaultValue={task?.title} /></label>
      <label className="block">{t("nlm.scenario")}<textarea name="scenario" required minLength={20} rows={6} className="input mt-1" defaultValue={task?.scenario} /></label>
      <label className="block">{t("nlm.outputs")}<textarea name="outputs" required minLength={5} rows={2} className="input mt-1" defaultValue={task?.outputs} /></label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label>{t("nlm.level")}<select name="level" className="input mt-1" defaultValue={task?.level_code}>{levels.map((l) => <option key={l.code} value={l.code}>{l.code} · {l.name[lang]}</option>)}</select></label>
        <label>{t("nlm.branch")}<select name="branch" className="input mt-1" defaultValue={task?.branch_code ?? ""}><option value="">{t("nlm.anyBranch")}</option>{branches.map((b) => <option key={b.code} value={b.code}>{b.name[lang]}</option>)}</select></label>
        <label>{t("nlm.aiMode")}<select name="ai_mode" className="input mt-1" defaultValue={task?.ai_mode}>{AI_MODES.map((m) => <option key={m} value={m}>{t(`nl.ai.${m}` as MessageKey)}</option>)}</select></label>
      </div>
      <fieldset><legend className="mb-1">{t("nlm.topics")}</legend>
        <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
          {topics.map((x) => <label key={x.code} className="flex gap-2"><input type="checkbox" name="topics" value={x.code} defaultChecked={task?.topic_codes.includes(x.code)} /><span><span className="font-mono text-xs">{prefix}{x.code}</span> {x.vi}</span></label>)}
        </div>
      </fieldset>
      <fieldset className="space-y-2"><legend className="mb-1">{t("nlm.criteria")}</legend>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[2fr_90px_3fr]">
            <input name="c_title" className="input" placeholder={t("nlm.critTitle")} aria-label={t("nlm.critTitle")} defaultValue={task?.rubric[i]?.title} />
            <input name="c_max" type="number" min={1} max={100} className="input" placeholder={t("nlm.critMax")} aria-label={t("nlm.critMax")} defaultValue={task?.rubric[i]?.max} />
            <input name="c_guide" className="input" placeholder={t("nlm.critGuide")} aria-label={t("nlm.critGuide")} defaultValue={task?.rubric[i]?.guide ?? ""} />
          </div>
        ))}
        {rows < 12 && <button type="button" className="btn-ghost" onClick={() => setRows(rows + 1)}>{t("nlm.addRow")}</button>}
      </fieldset>
      <label className="flex items-center gap-2"><input type="checkbox" name="portfolio" defaultChecked={task?.is_portfolio} />{t("nlm.portfolio")}</label>
    </ActionForm>
  );
}
