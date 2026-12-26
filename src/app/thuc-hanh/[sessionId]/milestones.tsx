"use client";
import { useCallback, useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import { dateLocale } from "@/i18n/config";
import { loadMilestonesAction, saveMilestoneAction } from "../actions";
import type { Milestone } from "@/lib/exam/practical";

/** Progress reports inside a project that runs for several days. The final work is still handed in with the submit button. */
export function Milestones({ sessionId, seq }: { sessionId: string; seq: number }) {
  const { t, locale } = useT();
  const [rows, setRows] = useState<Milestone[]>([]);
  const [text, setText] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await loadMilestonesAction(sessionId).catch(() => null);
    if (r) setRows(r.filter((m) => m.seq === seq));
  }, [sessionId, seq]);
  useEffect(() => { const id = setTimeout(() => void load(), 0); return () => clearTimeout(id); }, [load]);
  if (!rows.length) return null;
  const at = (d: string) => new Date(d).toLocaleString(dateLocale(locale));
  return (
    <section className="card space-y-4 text-sm">
      <div><h2 className="font-semibold">{t("live.msTitle")}</h2><p className="text-slate-600">{t("live.msLead")}</p></div>
      {rows.map((m) => (
        <div key={m.no} className="space-y-2 border-t border-slate-100 pt-3">
          <p className="font-medium">{(locale === "vi" ? m.title_vi : m.title_en) ?? m.title_vi} <span className="font-normal text-slate-500">{t("live.msDue", { time: at(m.due_at) })}</span></p>
          {m.submitted_at && <p className={m.late ? "text-amber-800" : "text-emerald-700"}>{t(m.late ? "live.msLate" : "live.msDone", { time: at(m.submitted_at) })}</p>}
          <textarea className="input min-h-28" maxLength={4000} aria-label={t("live.msWhat")} placeholder={t("live.msWhat")} value={text[m.no] ?? m.note ?? ""} onChange={(e) => setText({ ...text, [m.no]: e.target.value })} />
          <button type="button" className="btn-ghost" disabled={busy || (text[m.no] ?? "").trim().length < 10} onClick={async () => {
            setBusy(true); setMsg(null);
            const r = await saveMilestoneAction(sessionId, seq, m.no, text[m.no]).catch(() => ({ error: t("room.submitOffline") }) as { error?: string });
            setBusy(false); setMsg(r.error ?? t("live.msSaved"));
            if (!r.error) void load();
          }}>{t("live.msSend")}</button>
        </div>
      ))}
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
