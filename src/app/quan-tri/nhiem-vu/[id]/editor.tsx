"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { saveTaskAction } from "../actions";
import { POPULATIONS, type RubricCriterion, type TaskPayload } from "../shared";

export type Part = { level: string; component: string; marks: number };
const DOMAINS = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"];

const newCriterion = (): RubricCriterion => ({ title: "", is_critical: false, levels: [0, 1, 2].map((score) => ({ score, descriptor: "" })) });
const top = (c: RubricCriterion) => Math.max(0, ...c.levels.map((l) => l.score || 0));

export function TaskEditor({ initial, parts, editable }: { initial: TaskPayload; parts: Part[]; editable: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [v, setV] = useState<TaskPayload>(() => ({ ...initial, criteria: initial.criteria.length ? initial.criteria : Array.from({ length: 5 }, newCriterion) }));
  const [tools, setTools] = useState(initial.permitted_ai_tools.join("\n"));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const dirty = useRef(false);
  const set = (x: Partial<TaskPayload>) => { dirty.current = true; setV((o) => ({ ...o, ...x })); };
  const setCrit = (i: number, x: Partial<RubricCriterion>) => set({ criteria: v.criteria.map((c, k) => (k === i ? { ...c, ...x } : c)) });
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const levels = [...new Set(parts.map((p) => p.level))];
  const marks = parts.find((p) => p.level === v.level_code && p.component === v.component_type)?.marks;
  const total = Math.round(v.criteria.reduce((n, c) => n + top(c), 0) * 100) / 100;
  const toggle = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x].sort());
  const area = (k: "scenario_vi" | "scenario_en" | "expected_outputs" | "prohibited_actions" | "verification_rules", label: MessageKey, h = "min-h-24") => (
    <label className="block text-sm">{t(label)}<textarea required value={v[k]} maxLength={20000} onChange={(e) => set({ [k]: e.target.value })} className={`input mt-1 ${h}`} /></label>
  );
  const chips = (label: MessageKey, all: string[], k: "population_codes" | "domain_codes") => (
    <div className="text-sm">
      <p className="mb-1">{t(label)}</p>
      <div className="flex flex-wrap gap-1.5">
        {all.map((x) => (
          <label key={x} className={`cursor-pointer rounded-lg border px-2.5 py-1 has-focus-visible:ring-2 ${v[k].includes(x) ? "border-[var(--brand)] bg-[var(--sky)] font-semibold text-[var(--blue)]" : "border-slate-200 text-slate-600"}`}>
            <input type="checkbox" className="sr-only" checked={v[k].includes(x)} onChange={() => set({ [k]: toggle(v[k], x) })} />{x}
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await saveTaskAction({ ...v, permitted_ai_tools: tools.split("\n").map((x) => x.trim()).filter(Boolean) }).catch(() => ({ error: t("common.error"), ok: undefined, id: undefined }));
        setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: r.ok ?? "" });
        if (r.id) {
          dirty.current = false;
          if (v.id) router.refresh(); else router.replace(`/quan-tri/nhiem-vu/${r.id}`);
        }
      });
    }}>
      <fieldset disabled={!editable} className="space-y-5">
        <section className="card space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">{t("tk.level")}
              <select className="input mt-1" value={v.level_code} onChange={(e) => set({ level_code: e.target.value, component_type: parts.find((p) => p.level === e.target.value)?.component ?? "" })}>{levels.map((l) => <option key={l}>{l}</option>)}</select>
            </label>
            <label className="text-sm">{t("tk.comp")}
              <select className="input mt-1" required value={v.component_type} onChange={(e) => set({ component_type: e.target.value })}>
                {!v.component_type && <option value="">—</option>}
                {parts.filter((p) => p.level === v.level_code).map((p) => <option key={p.component} value={p.component}>{t(`tk.comps.${p.component}` as MessageKey)}</option>)}
              </select>
            </label>
            <label className="text-sm">{t("tk.time")}<input className="input mt-1" maxLength={60} value={v.duration_text} onChange={(e) => set({ duration_text: e.target.value })} /></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">{chips("tk.pops", POPULATIONS, "population_codes")}{chips("tk.doms", DOMAINS, "domain_codes")}</div>
        </section>
        <section className="card grid gap-4 lg:grid-cols-2">
          <label className="text-sm">{t("tk.titleVi")}<input required minLength={5} maxLength={300} className="input mt-1" value={v.title_vi} onChange={(e) => set({ title_vi: e.target.value })} /></label>
          <label className="text-sm">{t("tk.titleEn")}<input required minLength={5} maxLength={300} className="input mt-1" value={v.title_en} onChange={(e) => set({ title_en: e.target.value })} /></label>
          {area("scenario_vi", "tk.scVi", "min-h-56")}{area("scenario_en", "tk.scEn", "min-h-56")}
          {area("expected_outputs", "tk.out")}
          <label className="block text-sm">{t("tk.tools")}<textarea required value={tools} maxLength={2000} onChange={(e) => { dirty.current = true; setTools(e.target.value); }} className="input mt-1 min-h-24" /></label>
          {area("prohibited_actions", "tk.ban")}{area("verification_rules", "tk.ref")}
        </section>
        <section className="card space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">{t("tk.rubric")}</h2>
            <span className={`badge ${total === marks ? "!bg-emerald-100 !text-emerald-800" : "!bg-amber-100 !text-amber-800"}`}>{t("tk.total", { n: total, m: marks ?? "—" })}</span>
          </div>
          {v.criteria.map((c, i) => (
            <div key={i} className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium">{t("tk.crit", { n: i + 1 })}</span>
                <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={c.is_critical} onChange={(e) => setCrit(i, { is_critical: e.target.checked })} />{t("tk.isCrit")}</label>
                {editable && v.criteria.length > 2 && <button type="button" className="ml-auto text-xs text-red-700 underline" onClick={() => set({ criteria: v.criteria.filter((_, k) => k !== i) })}>{t("tk.del")}</button>}
              </div>
              <input required minLength={3} maxLength={500} className="input" placeholder={t("tk.critName")} aria-label={t("tk.critName")} value={c.title} onChange={(e) => setCrit(i, { title: e.target.value })} />
              {c.levels.map((l, k) => (
                <div key={k} className="flex items-center gap-2">
                  <input type="number" required min={0} max={100} step={0.5} className="input !w-20" aria-label={t("tk.score")} value={Number.isFinite(l.score) ? l.score : ""} onChange={(e) => setCrit(i, { levels: c.levels.map((x, z) => (z === k ? { ...x, score: e.target.valueAsNumber } : x)) })} />
                  <input required maxLength={1000} className="input" placeholder={t("tk.desc")} aria-label={t("tk.desc")} value={l.descriptor} onChange={(e) => setCrit(i, { levels: c.levels.map((x, z) => (z === k ? { ...x, descriptor: e.target.value } : x)) })} />
                  {editable && c.levels.length > 2 && <button type="button" className="px-1 text-slate-400 hover:text-red-700" aria-label={t("tk.del")} onClick={() => setCrit(i, { levels: c.levels.filter((_, z) => z !== k) })}>×</button>}
                </div>
              ))}
              {editable && c.levels.length < 8 && <button type="button" className="text-xs text-[var(--brand)] underline" onClick={() => setCrit(i, { levels: [...c.levels, { score: top(c) + 1, descriptor: "" }] })}>{t("tk.addStep")}</button>}
            </div>
          ))}
          {editable && v.criteria.length < 12 && <button type="button" className="btn-ghost" onClick={() => set({ criteria: [...v.criteria, newCriterion()] })}>{t("tk.addCrit")}</button>}
        </section>
      </fieldset>
      {msg && <p role="status" className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
      {editable && <button className="btn" disabled={pending}>{pending ? t("desk.saving") : t("tk.saveDraft")}</button>}
    </form>
  );
}
