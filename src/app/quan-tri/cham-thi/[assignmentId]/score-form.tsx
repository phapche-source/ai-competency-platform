"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { scoreAction } from "../actions";
import { DraftStatus, useDraft, type Work } from "./use-draft";

export type Criterion = {
  criterion_id: string; code: string; title: string; weight: number | null; is_critical: boolean;
  levels: { level_code: string; descriptor: string; score: number }[];
};

export function ScoreForm({ assignmentId, criteria, work }: { assignmentId: string; criteria: Criterion[]; work: Work }) {
  const { t } = useT();
  const start0 = work.final ?? work.draft;
  const [levels, setLevels] = useState<Record<string, string>>(start0?.levels ?? {});
  const [critical, setCritical] = useState(start0?.critical ?? false);
  const [rationale, setRationale] = useState(start0?.rationale ?? "");
  const [done, setDone] = useState(work.status === "COMPLETED");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const draft = useDraft(assignmentId, { levels, critical, rationale }, !done, work.draft?.saved_at);
  const score = criteria.reduce((s, c) => s + (c.levels.find((l) => l.level_code === levels[c.code])?.score ?? 0) * (c.weight ?? 1), 0);
  const max = criteria.reduce((s, c) => s + Math.max(0, ...c.levels.map((l) => l.score)) * (c.weight ?? 1), 0);
  const complete = criteria.every((c) => levels[c.code]) && rationale.trim().length >= 10;
  return (
    <section className="card h-fit space-y-4 xl:sticky xl:top-4">
      <h2 className="font-semibold">{t("adm.rtRubric")}</h2>
      <p className="text-xs text-slate-500">{t(done ? "mk.done" : "mk.draftNote")}</p>
      {criteria.map((c) => (
        <fieldset key={c.criterion_id} disabled={done} className="space-y-1">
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
      <label className="flex items-start gap-2 text-sm text-red-700"><input type="checkbox" className="mt-1" checked={critical} disabled={done} onChange={(e) => setCritical(e.target.checked)} />{t("adm.rtCriticalFail")}</label>
      <textarea className="input min-h-24 text-sm" placeholder={t("adm.rtRationale")} value={rationale} disabled={done} maxLength={8000} onChange={(e) => setRationale(e.target.value)} />
      <p className="text-sm font-semibold">{t("adm.rtTotal", { score: Math.round(score * 10) / 10, max: Math.round(max * 10) / 10 })}</p>
      {msg && <p className={`rounded px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
      {!done && <DraftStatus draft={draft} />}
      {!done && (
        <button className="btn" disabled={pending || !complete} onClick={() => window.confirm(t("mk.confirm")) && start(async () => {
          await draft.stop();
          const r = await scoreAction(assignmentId, levels, critical, rationale).catch(() => ({ error: t("common.error") }));
          if ("message" in r) { setDone(true); setMsg({ ok: true, text: r.message ?? "" }); }
          else { draft.resume(); setMsg({ ok: false, text: r.error ?? t("common.error") }); }
        })}>{pending ? t("adm.rtSaving") : t("adm.rtSave")}</button>
      )}
    </section>
  );
}
