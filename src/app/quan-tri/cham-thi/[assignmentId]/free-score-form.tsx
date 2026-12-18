"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { scoreFreeAction } from "../actions";

export type FreeItem = { item_id: string; position: number; item_type: string; stem: { vi?: string; en?: string } | string; max_points: number; answer_text: string | null };

/** Part 1 free-response items (L3–L5): each item scored 0..max_points; two raters independently, a third on disagreement. */
export function FreeScoreForm({ assignmentId, items, done }: { assignmentId: string; items: FreeItem[]; done: boolean }) {
  const { t, locale } = useT();
  const en = locale === "en";
  const [points, setPoints] = useState<Record<string, string>>({});
  const [rationale, setRationale] = useState("");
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
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3">{i.answer_text || t("adm.rtNoAnswer")}</pre>
            <label className="flex items-center gap-2">
              {t("adm.rtPoints")}
              <input type="number" min={0} max={i.max_points} step={0.5} className="input w-24" disabled={done} value={points[i.item_id] ?? ""}
                onChange={(e) => setPoints({ ...points, [i.item_id]: e.target.value })} />
              <span className="text-slate-500">/ {i.max_points}</span>
            </label>
          </article>
        );
      })}
      <section className="card space-y-3">
        <textarea className="input min-h-24 text-sm" placeholder={t("adm.rtRationale")} value={rationale} disabled={done} onChange={(e) => setRationale(e.target.value)} />
        <p className="text-sm font-semibold">{t("adm.rtTotal", { score: Math.round(sum * 10) / 10, max })}</p>
        {msg && <p className={`rounded px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
        {done ? <p className="text-sm text-emerald-700">{t("adm.rtAlready")}</p> : (
          <button className="btn" disabled={pending || !valid || rationale.trim().length < 10} onClick={() => start(async () => {
            const r = await scoreFreeAction(assignmentId, parsed, rationale);
            setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: r.message ?? "" });
          })}>{pending ? t("adm.rtSaving") : t("adm.rtSave")}</button>
        )}
      </section>
    </div>
  );
}
