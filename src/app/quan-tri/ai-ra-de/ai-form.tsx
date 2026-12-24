"use client";
import { useActionState, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { generateAction, saveGeneratedAction, type GenerateState } from "./actions";

type Tpl = { tag: string; name: string; summary: string; custom: boolean; populations: string[]; domains: string[] };

type Opt = { code: string; name: string };

export function AiAuthoringForm({ populations, competencies, levels, templates }: { populations: Opt[]; competencies: Opt[]; levels: { order: number; code: string; name: string }[]; templates: Tpl[] }) {
  const { t } = useT();
  const [pop, setPop] = useState("F6");
  const [comp, setComp] = useState("D1.1");
  const [tpl, setTpl] = useState("");
  const usable = templates.filter((x) => (!x.populations.length || x.populations.includes(pop)) && (!x.domains.length || x.domains.includes(comp.slice(0, 2))));
  const chosenTpl = usable.find((x) => x.tag === tpl);
  const [state, action, pending] = useActionState<GenerateState | undefined, FormData>(generateAction, undefined);
  const [picked, setPicked] = useState<Record<number, boolean>>({});
  const [saveState, setSaveState] = useState<GenerateState | null>(null);
  const [saving, startSave] = useTransition();
  const items = state?.items ?? [];

  const save = () => {
    const chosen = items.filter((_, i) => picked[i]);
    if (!state?.spec || chosen.length === 0) return;
    startSave(async () => setSaveState(await saveGeneratedAction(JSON.stringify({ spec: state.spec, items: chosen }))));
  };

  return (
    <div className="space-y-6">
      <form action={(fd) => { setPicked({}); setSaveState(null); action(fd); }} className="card grid gap-4 md:grid-cols-3">
        <label className="text-sm">{t("admin.aiPopulation")}
          <select name="population" className="input mt-1" value={pop} onChange={(e) => setPop(e.target.value)}>
            {populations.map((p) => <option key={p.code} value={p.code}>{p.code} · {p.name}</option>)}
          </select>
        </label>
        <label className="text-sm">{t("admin.aiCompetency")}
          <select name="competency" className="input mt-1" value={comp} onChange={(e) => setComp(e.target.value)}>
            {competencies.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
          </select>
        </label>
        <label className="text-sm">{t("admin.aiLevel")}
          <select name="level" className="input mt-1" defaultValue={state?.spec?.level ?? 1}>
            {levels.map((l) => <option key={l.order} value={l.order}>{l.code} · {l.name}</option>)}
          </select>
        </label>
        <label className="text-sm">{t("admin.aiDifficulty")}
          <select name="difficulty" className="input mt-1" defaultValue={state?.spec?.difficulty ?? "EASY"}>
            <option value="EASY">{t("admin.aiEasy")}</option><option value="MEDIUM">{t("admin.aiMedium")}</option><option value="HARD">{t("admin.aiHard")}</option>
          </select>
        </label>
        <label className="text-sm">{t("admin.aiCount")}
          <input name="count" type="number" min={1} max={5} defaultValue={state?.spec?.count ?? 3} className="input mt-1" />
        </label>
        <label className="text-sm md:col-span-3">{t("admin.aiTemplate")}
          <select name="template" className="input mt-1" value={chosenTpl ? tpl : ""} onChange={(e) => setTpl(e.target.value)}>
            <option value="">{t("admin.aiNoTemplate")}</option>
            {usable.map((x) => <option key={x.tag} value={x.tag}>{x.name}{x.custom ? ` (${t("admin.aiCustom")})` : ""}</option>)}
          </select>
          {chosenTpl && <span className="mt-1 block text-xs text-slate-500">{chosenTpl.summary}</span>}
        </label>
        <label className="text-sm md:col-span-3">{t("admin.aiInstruction")}
          <textarea name="instruction" rows={2} className="input mt-1" placeholder={t("admin.aiInstructionPh")} defaultValue={state?.spec?.instruction ?? ""} />
        </label>
        <div className="md:col-span-3">
          <button className="btn" disabled={pending}>{pending ? t("admin.aiGenerating") : t("admin.aiGenerate")}</button>
        </div>
      </form>

      {state?.error && <p className="card border-red-200 text-sm text-red-700">{state.error}</p>}
      {state?.cell && (
        <p className="text-sm text-slate-600">{t("admin.aiCell", { need: state.cell.formNeeds, have: state.cell.bankHas })}</p>
      )}

      {items.map((it, i) => {
        const flags = it.self_check;
        const ok = flags.single_best_answer && flags.fits_level && flags.fits_population_context && flags.no_brand_dependency;
        return (
          <div key={i} className={`card space-y-3 ${picked[i] ? "border-[var(--brand)]" : ""}`}>
            <label className="flex items-start gap-3">
              <input type="checkbox" className="mt-1" checked={!!picked[i]} onChange={(e) => setPicked({ ...picked, [i]: e.target.checked })} />
              <div className="space-y-1">
                <p className="font-medium">{it.stem_vi}</p>
                <p className="text-sm text-slate-500">{it.stem_en}</p>
              </div>
            </label>
            <ul className="space-y-1 text-sm">
              {it.options.map((o) => (
                <li key={o.key} className={o.key === it.correct ? "font-semibold text-green-700" : ""}>
                  {o.key}. {o.text_vi} <span className="text-slate-400">/ {o.text_en}</span>
                  <div className="text-xs font-normal text-slate-500">{o.why_en}</div>
                </li>
              ))}
            </ul>
            <p className="text-sm"><span className="text-slate-500">{t("admin.aiExplain")}</span> {it.rationale_vi}</p>
            <p className="text-xs">
              <span className="badge mr-1">{it.cognitive_demand}</span>
              <span className={`badge ${ok ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>{t("admin.aiSelfCheck", { r: ok ? t("admin.aiPass") : t("admin.aiReview") })}</span>
              {flags.notes && <span className="ml-2 text-slate-500">{flags.notes}</span>}
            </p>
            <p className="flex flex-wrap items-center gap-1 text-xs">
              <span className="text-slate-500">{t("admin.aiAutoCheck")}:</span>
              {it.quality.flags.length === 0
                ? <span className="badge bg-green-100 text-green-800">{t("admin.flags.OK")}</span>
                : it.quality.flags.map((f) => (
                  <span key={f} className="badge bg-red-100 text-red-800">{t(`admin.flags.${f}` as MessageKey, { pct: Math.round(it.quality.maxSimilarity * 100) })}</span>
                ))}
            </p>
          </div>
        );
      })}

      {items.length > 0 && (
        <div className="flex items-center gap-3">
          <button className="btn" onClick={save} disabled={saving || !Object.values(picked).some(Boolean)}>
            {saving ? t("admin.aiSaving") : t("admin.aiSave", { n: Object.values(picked).filter(Boolean).length })}
          </button>
          {saveState?.saved && <span className="text-sm text-green-700">{t("admin.aiSaved", { n: saveState.saved.codes.length })}{saveState.saved.failed.length > 0 && ` ${t("admin.aiSaveFailed", { list: saveState.saved.failed.join("; ") })}`}</span>}
          {saveState?.error && <span className="text-sm text-red-700">{saveState.error}</span>}
        </div>
      )}
    </div>
  );
}
