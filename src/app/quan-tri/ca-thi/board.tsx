"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { dateLocale } from "@/i18n/config";
import { formatExamDate } from "@/lib/booking/types";
import { ActionForm } from "../action-form";
import { saveShiftAction, saveSlotAction, setClosureAction } from "./actions";
import type { ScheduleCenter, ScheduleSlot, Shift } from "./shared";

type Closure = { date: string; reason: string | null };
type Panel = { date: string; slot: ScheduleSlot | null };

const booked = (s: ScheduleSlot) => s.held + s.confirmed;
const tone = (s: ScheduleSlot) =>
  !s.is_open ? "border-slate-200 bg-slate-100 text-slate-500"
  : booked(s) >= s.capacity ? "border-amber-200 bg-amber-50 text-amber-800"
  : "border-emerald-200 bg-emerald-50 text-emerald-800";

export function ScheduleBoard({ month, today, center, slots, closures }: { month: string; today: string; center: ScheduleCenter; slots: ScheduleSlot[]; closures: Closure[] }) {
  const { t, locale } = useT();
  const [panel, setPanel] = useState<Panel | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (panel) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [panel]);

  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const weekday = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(dateLocale(locale), { weekday: "short", timeZone: "UTC" });
  // Show the slot as the server now has it, so the panel is right after saving.
  const current = panel?.slot ? slots.find((s) => s.id === panel.slot!.id) ?? null : null;
  const closure = panel ? closures.find((c) => c.date === panel.date) : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-xs text-slate-600">
        {([["open", "bg-emerald-300"], ["full", "bg-amber-300"], ["closed", "bg-slate-300"]] as const).map(([k, c]) => (
          <span key={k} className="inline-flex items-center gap-1.5"><i className={`h-2.5 w-2.5 rounded-full ${c}`} />{t(k === "open" ? "sch.legendOpen" : k === "full" ? "sch.legendFull" : "sch.legendClosed")}</span>
        ))}
      </div>
      <div className="grid gap-2 md:grid-cols-7 md:gap-1.5">
        {Array.from({ length: 7 }, (_, i) => <div key={i} className="hidden text-center text-xs font-semibold text-slate-500 md:block">{weekday(i)}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} className="hidden md:block" />)}
        {days.map((d, i) => {
          const list = slots.filter((s) => s.exam_date === d);
          const off = closures.find((c) => c.date === d);
          const past = d < today;
          return (
            <div key={d} className={`min-w-0 rounded-xl border p-2 md:min-h-28 ${panel?.date === d ? "border-[var(--brand)]" : "border-slate-200"} ${off ? "bg-slate-50" : "bg-white"} ${past ? "opacity-60" : ""}`}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className={`font-semibold ${d === today ? "text-[var(--brand)]" : ""}`}><span className="mr-1 text-xs font-normal text-slate-500 md:hidden">{weekday((lead + i) % 7)}</span>{i + 1}</span>
                {!past && <button type="button" className="rounded px-2 text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={t("sch.add", { date: formatExamDate(d, locale) })} onClick={() => setPanel({ date: d, slot: null })}>+</button>}
              </div>
              {off && <p className="mb-1 truncate text-xs text-slate-500" title={off.reason ?? undefined}>{t("sch.closed")}{off.reason ? `: ${off.reason}` : ""}</p>}
              <div className="flex flex-wrap gap-1 md:flex-col">
                {list.map((s) => (
                  <button key={s.id} type="button" onClick={() => setPanel({ date: d, slot: s })} title={s.shift_name ?? undefined}
                    className={`rounded border px-1.5 py-1 text-left text-xs tabular-nums ${tone(s)} ${panel?.slot?.id === s.id ? "ring-2 ring-[var(--brand)]" : ""}`}>
                    {s.start_time} · {booked(s)}/{s.capacity}{s.program_code !== "ALL" ? ` · ${s.program_code}` : ""}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {panel && (
        <section ref={panelRef} className="card scroll-mt-24 space-y-4 border-[var(--brand)]">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-semibold">{panel.slot ? t("sch.edit") : t("sch.new")} · {formatExamDate(panel.date, locale)}</h2>
            <button type="button" className="text-sm text-slate-500 underline" onClick={() => setPanel(null)}>{t("desk.close")}</button>
          </div>
          {closure && !panel.slot ? null : (
            <SlotForm key={current ? `${current.id}-${current.capacity}-${current.is_open}` : `new-${panel.date}`} center={center} date={panel.date} slot={current} past={panel.date < today} />
          )}
          {panel.date >= today && (
            <ClosureForm key={`${panel.date}-${!!closure}`} centerId={center.id} date={panel.date} closed={!!closure}
              people={slots.filter((s) => s.exam_date === panel.date).reduce((n, s) => n + booked(s), 0)} />
          )}
        </section>
      )}
    </div>
  );
}

function SlotForm({ center, date, slot, past }: { center: ScheduleCenter; date: string; slot: ScheduleSlot | null; past: boolean }) {
  const { t, locale } = useT();
  const n = slot ? booked(slot) : 0;
  const fixed = n > 0;
  return (
    <ActionForm action={saveSlotAction} submit={past ? undefined : t("desk.save")}>
      <input type="hidden" name="id" value={slot?.id ?? ""} />
      <input type="hidden" name="center_id" value={center.id} />
      <input type="hidden" name="program_code" value={slot?.program_code ?? "ALL"} />
      {slot && (
        <p className="text-sm text-slate-600">
          <span className="font-mono text-xs">{slot.code}</span> · {t("sch.booked", { n })}
          {n > 0 && <> · <Link className="text-[var(--brand)] underline" href={`/quan-tri/dang-ky?slot=${slot.id}`}>{t("sch.people")}</Link></>}
          {slot.deadline && <> · {t("sch.deadline", { at: new Date(slot.deadline).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) })}</>}
        </p>
      )}
      <fieldset disabled={past} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="text-sm">{t("sch.date")}<input type="date" name="exam_date" required defaultValue={slot?.exam_date ?? date} readOnly={fixed} className="input mt-1" /></label>
        <label className="text-sm">{t("sch.checkin")}<input type="time" name="checkin_time" defaultValue={slot?.checkin_time ?? ""} readOnly={fixed} className="input mt-1" /></label>
        <label className="text-sm">{t("sch.start")}<input type="time" name="start_time" required defaultValue={slot?.start_time ?? ""} readOnly={fixed} className="input mt-1" /></label>
        <label className="text-sm">{t("sch.end")}<input type="time" name="end_time" required defaultValue={slot?.end_time ?? ""} readOnly={fixed} className="input mt-1" /></label>
        <label className="text-sm">{t("sch.capacity")}<input type="number" name="capacity" required min={Math.max(1, n)} max={2000} defaultValue={slot?.capacity ?? center.shifts[0]?.capacity ?? 30} className="input mt-1" /></label>
        <label className="text-sm">{t("sch.room")}
          <select name="room_id" defaultValue={slot?.room_id ?? ""} className="input mt-1">
            <option value="">{t("sch.noRoom")}</option>
            {center.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.capacity})</option>)}
          </select>
        </label>
        <label className="text-sm">{t("sch.name")}<input name="shift_name" maxLength={60} defaultValue={slot?.shift_name ?? ""} className="input mt-1" /></label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="is_open" defaultChecked={slot?.is_open ?? true} />{t("sch.open")}</label>
      </fieldset>
    </ActionForm>
  );
}

function ClosureForm({ centerId, date, closed, people }: { centerId: string; date: string; closed: boolean; people: number }) {
  const { t } = useT();
  return (
    <ActionForm action={setClosureAction} submit={closed ? t("sch.openDay") : t("sch.closeDay")} ghost className="space-y-2 border-t border-slate-100 pt-3">
      <input type="hidden" name="center_id" value={centerId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="closed" value={closed ? "0" : "1"} />
      {!closed && people > 0 && <p className="text-sm text-amber-700">{t("sch.closeWarn", { n: people })}</p>}
      {!closed && <input name="reason" maxLength={200} placeholder={t("sch.closeReason")} aria-label={t("sch.closeReason")} className="input max-w-xs" />}
    </ActionForm>
  );
}

export function ShiftForm({ centerId, shift }: { centerId: string; shift: Shift }) {
  const { t } = useT();
  return (
    <ActionForm action={saveShiftAction} submit={t("desk.save")} ghost className="space-y-2 rounded-xl border border-slate-200 p-3">
      <input type="hidden" name="center_id" value={centerId} />
      <input type="hidden" name="shift_key" value={shift.shift_key} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <label className="col-span-2 text-sm sm:col-span-1">{t("sch.name")}<input name="shift_name" required maxLength={60} defaultValue={shift.shift_name} className="input mt-1" /></label>
        <label className="text-sm">{t("sch.checkin")}<input type="time" name="checkin_time" defaultValue={shift.checkin_time ?? ""} className="input mt-1" /></label>
        <label className="text-sm">{t("sch.start")}<input type="time" name="start_time" required defaultValue={shift.start_time} className="input mt-1" /></label>
        <label className="text-sm">{t("sch.end")}<input type="time" name="end_time" required defaultValue={shift.end_time} className="input mt-1" /></label>
        <label className="text-sm">{t("sch.capacity")}<input type="number" name="capacity" required min={1} max={2000} defaultValue={shift.capacity} className="input mt-1" /></label>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={shift.is_active} />{t("sch.active")}</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="is_proposed" defaultChecked={shift.is_proposed} />{t("sch.proposed")}</label>
      </div>
    </ActionForm>
  );
}
