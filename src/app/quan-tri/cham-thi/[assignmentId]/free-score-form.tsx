"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { scoreFreeAction } from "../actions";
import { DraftStatus, useDraft, type Work } from "./use-draft";

export type FreeItem = { item_id: string; position: number; item_type: string; stem: { vi?: string; en?: string } | string; max_points: number; answer_text: string | null; marking_points?: string[] | null };

/** Part 1 free-response items (L3–L5): each item scored 0..max_points; two raters independently, a third on disagreement. */
export function FreeScoreForm({ assignmentId, items, work }: { assignmentId: string; items: FreeItem[]; work: Work }) {
  const { t, locale } = useT();
  const en = locale === "en";
  const start0 = work.final ?? work.draft;
  // Final and returned marks come back under "levels" (item id → points), drafts under "points".
  const [points, setPoints] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(start0?.points ?? start0?.levels ?? {}).map(([k, v]) => [k, String(v)])));
  const [rationale, setRationale] = useState(start0?.rationale ?? "");
  const [done, setDone] = useState(work.status === "COMPLETED");
  const draft = useDraft(assignmentId, { points, rationale }, !done, work.draft?.saved_at);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const parsed = Object.fromEntries(items.map((i) => [i.item_id, Number(points[i.item_id])]));
  const valid = items.every((i) => points[i.item_id] !== undefined && points[i.item_id] !== "" && parsed[i.item_id] >= 0 && parsed[i.item_id] <= Number(i.max_points));
  const sum = items.reduce((a, i) => a + (Number.isFinite(parsed[i.item_id]) ? parsed[i.item_id] : 0), 0);
  const max = items.reduce((a, i) => a + Number(i.max_points), 0);
  return (
    <div className="space-y-4">
      {items.map((i, n) => {
        const stem = typeof i.stem === "string" ? i.stem : (en ? i.stem.en || i.stem.vi : i.stem.vi || i.stem.en) ?? "";
        return (
          <article key={i.item_id} className="card space-y-2 text-sm">
            <p className="whitespace-pre-line font-medium">{n + 1}. {stem}</p>
            {i.marking_points?.length ? (
              <div className="rounded border border-amber-200 bg-amber-50 p-3">
                <p className="font-semibold text-amber-900">{t("mk.guide")}</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-slate-800">{i.marking_points.map((m, k) => <li key={k}>{m}</li>)}</ol>
                {i.marking_points.length === Number(i.max_points) && <p className="mt-1 text-xs text-slate-600">{t("mk.guideEach")}</p>}
              </div>
            ) : null}
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3">{i.answer_text || t("adm.rtNoAnswer")}</pre>
            <label className="flex items-center gap-2">
              {t("adm.rtPoints")}
              <span className="w-24 shrink-0">
                <input type="number" min={0} max={i.max_points} step={0.5} className="input" disabled={done} value={points[i.item_id] ?? ""}
                  onChange={(e) => setPoints({ ...points, [i.item_id]: e.target.value })} />
              </span>
              <span className="whitespace-nowrap text-slate-500">/ {i.max_points}</span>
            </label>
          </article>
        );
      })}
      <section className="card space-y-3">
        <textarea className="input min-h-24 text-sm" placeholder={t("adm.rtRationale")} value={rationale} disabled={done} onChange={(e) => setRationale(e.target.value)} />
        <p className="text-sm font-semibold">{t("adm.rtTotal", { score: Math.round(sum * 10) / 10, max })}</p>
        {msg && <p className={`rounded px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
        {done ? <p className="text-sm text-emerald-700">{t("mk.done")}</p> : <>
          <DraftStatus draft={draft} />
          <button className="btn" disabled={pending || !valid || rationale.trim().length < 10} onClick={() => window.confirm(t("mk.confirm")) && start(async () => {
            await draft.stop();
            const r = await scoreFreeAction(assignmentId, parsed, rationale).catch(() => ({ error: t("common.error") }));
            if ("message" in r) { setDone(true); setMsg({ ok: true, text: r.message ?? "" }); }
            else { draft.resume(); setMsg({ ok: false, text: r.error ?? t("common.error") }); }
          })}>{pending ? t("adm.rtSaving") : t("adm.rtSave")}</button>
        </>}
      </section>
    </div>
  );
}
