"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { formatExamDate, formatVnd } from "@/lib/booking/types";
import { ActionForm } from "../action-form";
import { cancelBookingAction, freeSlotsAction, moveBookingAction } from "./actions";
import type { FreeSlot } from "./shared";

type Props = { booking: { id: string; paid: boolean; program: string; days: number; active: boolean } };
const MOVE_FEE = 500_000;

/** Move or cancel one registration. The fee and refund shown here follow the published policy; the database applies the same rules. */
export function BookingTools({ booking: b }: Props) {
  const { t, locale } = useT();
  const [mode, setMode] = useState<"move" | "cancel" | null>(null);
  const [slots, setSlots] = useState<FreeSlot[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [aivac, setAivac] = useState(false);
  const [center, setCenter] = useState("");

  async function openMove() {
    setMode("move");
    if (slots) return;
    const r = await freeSlotsAction().catch(() => ({ slots: [], error: t("common.error") }));
    setErr(r.error ?? null);
    const usable = r.slots.filter((s) => s.program === "ALL" || s.program === b.program);
    setSlots(usable);
    setCenter(usable[0]?.center ?? "");
  }
  const centers = [...new Set((slots ?? []).map((s) => s.center))];
  const refund = aivac || b.days >= 14 ? 100 : b.days >= 7 ? 50 : 0;
  const cause = (
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="by_aivac" className="mt-1" checked={aivac} onChange={(e) => setAivac(e.target.checked)} />{t("reg.byAivac")}</label>
  );
  const reason = <input name="reason" required minLength={5} maxLength={500} placeholder={t("desk.reason")} aria-label={t("desk.reason")} className="input" />;

  return (
    <div className="space-y-3">
      {b.active && <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost !px-3 !py-1" aria-expanded={mode === "move"} onClick={() => (mode === "move" ? setMode(null) : openMove())}>{t("reg.move")}</button>
        <button type="button" className="btn-ghost !px-3 !py-1" aria-expanded={mode === "cancel"} onClick={() => setMode(mode === "cancel" ? null : "cancel")}>{t("reg.cancelBk")}</button>
      </div>}
      {mode === "move" && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <p>{t("reg.days", { n: b.days })} {aivac || b.days >= 7 || !b.paid ? t("reg.feeFree") : t("reg.feePay", { fee: formatVnd(MOVE_FEE) })} {t("reg.moveOnce")}</p>
          {err ? <p className="text-red-700">{err}</p> : !slots ? <p className="text-slate-500">{t("reg.loading")}</p> : !slots.length ? <p className="text-slate-600">{t("reg.noSlots")}</p> : (
            <ActionForm action={moveBookingAction} submit={t("reg.move")}>
              <input type="hidden" name="booking_id" value={b.id} />
              <div className="grid gap-2 sm:grid-cols-2">
                <select className="input" aria-label={t("dc.center")} value={center} onChange={(e) => setCenter(e.target.value)}>{centers.map((c) => <option key={c}>{c}</option>)}</select>
                <select name="slot_id" key={center} required defaultValue="" className="input" aria-label={t("reg.pickSlot")}>
                  <option value="" disabled>{t("reg.pickSlot")}</option>
                  {slots.filter((s) => s.center === center).map((s) => <option key={s.id} value={s.id}>{formatExamDate(s.date, locale)} · {s.start}–{s.end} · {t("reg.left", { n: s.left })}</option>)}
                </select>
              </div>
              {reason}{cause}
            </ActionForm>
          )}
        </div>
      )}
      {mode === "cancel" && (
        <div className={b.active ? "space-y-3 rounded-xl border border-red-100 bg-red-50/40 p-3" : ""}>
          {b.active && <p>{t("reg.days", { n: b.days })} {!b.paid ? t("reg.unpaidCancel") : refund ? t("reg.refund", { pct: refund }) : t("reg.refundNone")}</p>}
          {/* Stays mounted after the cancellation, so its answer (and any email problem) can still be read. */}
          <ActionForm action={cancelBookingAction} submit={b.active ? t("reg.confirmCancel") : undefined}>
            {b.active && <><input type="hidden" name="booking_id" value={b.id} />{reason}{cause}</>}
          </ActionForm>
        </div>
      )}
    </div>
  );
}
