"use client";
import { useState } from "react";
import { contentLang, type MessageKey } from "@/i18n/config";
import { useT } from "@/i18n/client";
import { AI_MODES, DIFFICULTIES, ITEM_TYPES, KINDS, type AiMode, type Branch, type Level, type Topic } from "@/lib/nls/types";
import { ActionForm } from "../../action-form";
import { saveBlueprintAction } from "../actions";
import type { Blueprint } from "../shared";

const cellKey = (topic: string, level: string, difficulty: string, type: string) => [topic, level, difficulty, type].join("|");

/** Grid: one row per competency, one column per level and difficulty; the question type picks which layer is being filled. */
export function BlueprintEditor({ program, prefix, levels, branches, topics, blueprint: b }: { program: string; prefix: string; levels: Level[]; branches: Branch[]; topics: Topic[]; blueprint?: Blueprint }) {
  const { t, locale } = useT();
  const lang = contentLang(locale);
  const [cells, setCells] = useState<Record<string, number>>(() => Object.fromEntries((b?.cells ?? []).map((c) => [cellKey(c.topic, c.level, c.difficulty, c.type), c.n])));
  const [shown, setShown] = useState<string[]>(() => (b ? levels.map((l) => l.code).filter((l) => b.cells.some((c) => c.level === l) || b.tasks.some((x) => x.level === l)) : [levels[0]?.code]));
  const [type, setType] = useState<string>("mcq");
  const [kind, setKind] = useState<string>(b?.kind ?? "DIAGNOSTIC");
  const [branch, setBranch] = useState(b?.branch_code ?? "");
  const [tasks, setTasks] = useState<Record<string, { n: number; ai: string }>>(() => Object.fromEntries((b?.tasks ?? []).map((x) => [x.level, { n: x.n, ai: x.ai_mode ?? "" }])));
  // Levels that are switched off keep their numbers on screen but are not sent.
  const entries = Object.entries(cells).map(([k, n]) => { const [topic, level, difficulty, ty] = k.split("|"); return { topic, level, difficulty, type: ty, n }; }).filter((c) => c.n > 0 && shown.includes(c.level));
  // Manager competencies are measured only in the managers' paper.
  const rows = topics.filter((x) => !x.code.startsWith("QL.") || branch === "CBQL");
  const visible = levels.filter((l) => shown.includes(l.code));
  const save = (f: FormData) => saveBlueprintAction({
    id: b?.id ?? null, program, title: String(f.get("title")), kind, branch, minutes: Number(f.get("minutes")), practical_minutes: Number(f.get("practical_minutes")) || 0,
    cells: entries.filter((c) => rows.some((r) => r.code === c.topic)),
    tasks: shown.filter((l) => tasks[l]?.n > 0).map((l) => ({ level: l, n: tasks[l].n, ai_mode: (tasks[l].ai || null) as AiMode | null })),
  });
  return (
    <ActionForm action={save} submit={t("nlm.save")} className="space-y-4 text-sm">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="sm:col-span-2">{t("nlm.bpTitle")}<input name="title" required maxLength={200} className="input mt-1" defaultValue={b?.title} /></label>
        <label>{t("nlm.kind")}<select className="input mt-1" value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map((k) => <option key={k} value={k}>{t(`nl.kind.${k}` as MessageKey)}</option>)}</select></label>
        <label>{t("nlm.branch")}<select className="input mt-1" value={branch} onChange={(e) => setBranch(e.target.value)}><option value="">{t("nlm.anyBranch")}</option>{branches.map((x) => <option key={x.code} value={x.code}>{x.name[lang]}</option>)}</select></label>
        <label>{t("nlm.minutes")}<input name="minutes" type="number" min={5} max={300} required className="input mt-1" defaultValue={b?.minutes ?? 30} /></label>
        <label>{t("nlm.pMinutes")}<input name="practical_minutes" type="number" min={0} max={600} className="input mt-1" defaultValue={b?.practical_minutes ?? 0} /></label>
      </div>
      <fieldset className="flex flex-wrap gap-4"><legend className="mb-1">{t("nlm.bpLevels")}</legend>
        {levels.map((l) => <label key={l.code} className="flex items-center gap-1.5"><input type="checkbox" checked={shown.includes(l.code)} onChange={(e) => setShown((s) => (e.target.checked ? [...s, l.code] : s.filter((x) => x !== l.code)))} />{l.code} · {l.name[lang]}</label>)}
      </fieldset>
      <div className="flex flex-wrap items-end gap-4">
        <label>{t("nlm.bpType")}<select className="input mt-1" value={type} onChange={(e) => setType(e.target.value)}>{ITEM_TYPES.map((x) => <option key={x} value={x}>{t(`nlm.ty.${x}` as MessageKey)}</option>)}</select></label>
        <p className="pb-2 font-semibold">{t("nlm.bpTotal", { n: entries.reduce((s, c) => s + c.n, 0) })}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl" aria-label={t("nlm.bpGrid")}>
          <thead>
            <tr><th />{visible.map((l) => <th key={l.code} colSpan={3} className="!text-center">{l.code}</th>)}</tr>
            <tr><th />{visible.flatMap((l) => DIFFICULTIES.map((d) => <th key={l.code + d} className="!px-1 !text-center text-xs font-normal">{t(`nlm.df.${d}` as MessageKey)}</th>))}</tr>
          </thead>
          <tbody>{rows.map((x) => (
            <tr key={x.code}><td className="min-w-56"><span className="font-mono text-xs text-slate-500">{prefix}{x.code}</span> {x.vi}</td>
              {visible.flatMap((l) => DIFFICULTIES.map((d) => {
                const k = cellKey(x.code, l.code, d, type);
                return <td key={k} className="!px-1"><input type="number" min={0} max={50} className="input !w-14 !px-1 text-center" aria-label={`${x.code} ${l.code} ${t(`nlm.df.${d}` as MessageKey)}`} value={cells[k] || ""} onChange={(e) => setCells((c) => ({ ...c, [k]: Math.max(0, Math.trunc(Number(e.target.value)) || 0) }))} /></td>;
              }))}</tr>
          ))}</tbody>
        </table>
      </div>
      <fieldset className="space-y-2"><legend className="mb-1">{t("nlm.bpTasks")}</legend>
        {visible.map((l) => {
          const cur = tasks[l.code] ?? { n: 0, ai: "" };
          const set = (x: Partial<typeof cur>) => setTasks((s) => ({ ...s, [l.code]: { ...cur, ...x } }));
          return <div key={l.code} className="flex flex-wrap items-center gap-2"><span className="w-12 font-medium">{l.code}</span>
            <input type="number" min={0} max={10} className="input !w-20" aria-label={`${t("nlm.bpTasks")} ${l.code}`} value={cur.n || ""} onChange={(e) => set({ n: Math.trunc(Number(e.target.value)) || 0 })} />
            <select className="input !w-auto" aria-label={`${t("nlm.aiMode")} ${l.code}`} value={cur.ai} onChange={(e) => set({ ai: e.target.value })}><option value="">{t("nlm.anyMode")}</option>{AI_MODES.map((m) => <option key={m} value={m}>{t(`nl.ai.${m}` as MessageKey)}</option>)}</select></div>;
        })}
      </fieldset>
    </ActionForm>
  );
}
