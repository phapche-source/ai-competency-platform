"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { scoreAction } from "../actions";

export type Criterion = {
  criterion_id: string; code: string; title: string; weight: number | null; is_critical: boolean;
  levels: { level_code: string; descriptor: string; score: number }[];
};

export function ScoreForm({ assignmentId, criteria }: { assignmentId: string; criteria: Criterion[] }) {
  const { t } = useT();
  const [levels, setLevels] = useState<Record<string, string>>({});
  const [critical, setCritical] = useState(false);
  const [rationale, setRationale] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const score = criteria.reduce((s, c) => s + (c.levels.find((l) => l.level_code === levels[c.code])?.score ?? 0) * (c.weight ?? 1), 0);
  const max = criteria.reduce((s, c) => s + Math.max(0, ...c.levels.map((l) => l.score)) * (c.weight ?? 1), 0);
  const complete = criteria.every((c) => levels[c.code]) && rationale.trim().length >= 10;
  return (
    <section className="card h-fit space-y-4 xl:sticky xl:top-4">
      <h2 className="font-semibold">{t("adm.rtRubric")}</h2>
      {criteria.map((c) => (
        <fieldset key={c.criterion_id} className="space-y-1">
          <legend className="text-sm font-medium">{c.code} · {c.title}{c.is_critical && <span className="badge ml-2 !bg-red-100 !text-red-800">{t("adm.rtCritical")}</span>}</legend>
          <div className="grid gap-1">
            {c.levels.map((l) => (
              <label key={l.level_code} className={`flex cursor-pointer gap-2 rounded border px-2 py-1 text-xs ${levels[c.code] === l.level_code ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-200"}`}>
                <input type="radio" name={c.code} className="mt-0.5" checked={levels[c.code] === l.level_code} onChange={() => setLevels({ ...levels, [c.code]: l.level_code })} />
                <span><b>{l.level_code} ({l.score})</b> {l.descriptor}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <label className="flex items-start gap-2 text-sm text-red-700"><input type="checkbox" className="mt-1" checked={critical} onChange={(e) => setCritical(e.target.checked)} />{t("adm.rtCriticalFail")}</label>
      <textarea className="input min-h-24 text-sm" placeholder={t("adm.rtRationale")} value={rationale} onChange={(e) => setRationale(e.target.value)} />
      <p className="text-sm font-semibold">{t("adm.rtTotal", { score: Math.round(score * 10) / 10, max: Math.round(max * 10) / 10 })}</p>
      {msg && <p className={`rounded px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
      <button className="btn" disabled={pending || !complete} onClick={() => start(async () => {
        const r = await scoreAction(assignmentId, levels, critical, rationale);
        setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: r.message ?? "" });
      })}>{pending ? t("adm.rtSaving") : t("adm.rtSave")}</button>
    </section>
  );
}
