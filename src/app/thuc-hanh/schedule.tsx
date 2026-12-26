"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { formatExamDate } from "@/lib/booking/types";
import type { PracticalSchedule } from "@/lib/exam/practical";
import { bookPracticalAction } from "./actions";

/** Official practical exam: the candidate picks a session after the theory score opens a level. */
export function ScheduleCard({ s }: { s: PracticalSchedule }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [slot, setSlot] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [busy, start] = useTransition();
  const b = s.booking;
  const send = (id: string | null) => start(async () => {
    const r = await bookPracticalAction(id).catch(() => ({ error: t("common.error") }));
    setMsg(r);
    if (!("error" in r) || !r.error) { setSlot(""); router.refresh(); }
  });
  return (
    <section className="card space-y-4">
      <div><h2 className="font-semibold">{t("gate.pbTitle")}</h2><p className="text-sm text-slate-600">{t("gate.pbLead")} {!b && t("gate.pbSameDay")}</p></div>
      {b && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <p className="font-semibold">{t("gate.pbYours")}</p>
          <p>{formatExamDate(b.date, locale)}, {b.start} – {b.end}</p>
          <p>{b.center}. {b.address}</p>
          {b.room && <p>{b.room}{b.seat_no ? `, ${t("gate.pbSeat", { n: b.seat_no })}` : ""}</p>}
        </div>
      )}
      {(!b || b.can_change) && (s.slots.length ? (
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="min-w-0 grow">{t("gate.pbPick")}
            <select className="input mt-1" value={slot} onChange={(e) => setSlot(e.target.value)}>
              <option value="">…</option>
              {s.slots.map((x) => <option key={x.id} value={x.id}>{formatExamDate(x.date, locale)}, {x.start} – {x.end}, {x.center} ({t("gate.pbLeft", { n: x.remaining })})</option>)}
            </select>
          </label>
          <button type="button" className="btn" disabled={!slot || busy} onClick={() => send(slot)}>{t(b ? "gate.pbMove" : "gate.pbBook")}</button>
          {b && <button type="button" className="btn-ghost" disabled={busy} onClick={() => { if (window.confirm(t("gate.pbCancelAsk"))) send(null); }}>{t("gate.pbCancel")}</button>}
        </div>
      ) : !b && <p className="text-sm text-slate-600">{t("gate.pbNone")}</p>)}
      {msg && <p role="status" className={`text-sm ${msg.error ? "text-red-700" : "text-emerald-800"}`}>{msg.error ?? msg.ok}</p>}
    </section>
  );
}
