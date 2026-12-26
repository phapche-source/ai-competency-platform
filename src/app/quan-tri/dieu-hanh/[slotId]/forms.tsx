"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import {
  allAbsentAction, assignStaffAction, attendanceAction, closeSlotAction, machineAction, practicalCheckinAction, removeStaffAction, reopenSlotAction, saveFormsAction, saveSettingsAction,
  seatAllAction, setSeatAction,
} from "../actions";
import { DUTIES, type Board, type Person } from "../shared";

const Slot = ({ id }: { id: string }) => <input type="hidden" name="slot" value={id} />;

export function PeopleTable({ b, edit }: { b: Board; edit: boolean }) {
  const { t } = useT();
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("eo.listTitle", { n: b.people.length })}</h2>
        <button type="button" className="btn-ghost print:hidden" onClick={() => window.print()}>{t("eo.print")}</button>
      </div>
      {b.people.length > 0 && (
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>{t("eo.seat")}</th><th>{t("eo.people")}</th><th>{t("ci.nav")}</th><th>{t("eo.paper")}</th>{edit && <th className="print:hidden" />}</tr></thead>
          <tbody>
            {b.people.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap">{p.seat_no ? <><b className="text-base tabular-nums">{p.seat_no}</b><div className="text-xs text-slate-500">{p.room}</div></> : <span className="text-amber-700">{t("eo.noSeat")}</span>}</td>
                <td><span className="font-medium">{p.name}</span><div className="text-xs text-slate-500">{p.code} · {p.framework} · {t(`eo.kind.${p.kind}`)}{p.dob ? ` · ${p.dob.split("-").reverse().join("/")}` : ""}</div>
                  {p.support_note && <div className="text-xs text-amber-800">{t("eo.support", { note: p.support_note })}</div>}</td>
                <td><span className={p.identity === "MANUAL_VERIFIED" ? "text-emerald-700" : p.identity === "PENDING" ? "text-slate-600" : "text-red-700"}>{t(`eo.id.${p.identity}`)}</span>
                  <div className={`text-xs ${p.attendance === "ABSENT" ? "text-red-700" : p.attendance === "LATE" ? "text-amber-700" : "text-slate-500"}`}>{p.attendance ? t(`eo.att.${p.attendance}`) : t("eo.attNone")}{p.note ? `: ${p.note}` : ""}</div></td>
                <td className="text-sm">{p.session_status ? t(`eo.ses.${p.session_status}`) : t("eo.sesNone")}{p.session_code && <div className="font-mono text-xs text-slate-500">{p.session_code}</div>}</td>
                {edit && <td className="print:hidden"><PersonTools b={b} p={p} /></td>}
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {edit && b.people.some((p) => !p.attendance) && (
        <ActionForm action={allAbsentAction} submit={t("eo.allAbsent")} ghost confirm={t("eo.allAbsentAsk")} className="space-y-2 print:hidden"><Slot id={b.slot.id} /></ActionForm>
      )}
    </section>
  );
}

function PersonTools({ b, p }: { b: Board; p: Person }) {
  const { t } = useT();
  const hidden = <><Slot id={b.slot.id} /><input type="hidden" name="person" value={p.id} /></>;
  return (
    <Modal label={t("eo.manage")} title={p.name}>
      <ActionForm action={setSeatAction} submit={t("desk.save")} ghost className="flex flex-wrap items-end gap-3">
        {hidden}
        <label>{t("eo.roomSel")}<select name="room" defaultValue={p.room_id ?? b.slot.room_id ?? b.rooms[0]?.id} className="input mt-1">{b.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label>{t("eo.seatNo")}<input name="seat" type="number" min={1} defaultValue={p.seat_no ?? ""} className="input mt-1 block !w-24" /></label>
      </ActionForm>
      {p.kind === "PRACTICAL" && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="font-medium">{t("eo.verify")}</p>
          <ActionForm action={practicalCheckinAction} submit={t("eo.verifyOk")}>{hidden}<input type="hidden" name="what" value="VERIFIED" /></ActionForm>
          <ActionForm action={practicalCheckinAction} submit={t("eo.verifyNo")} ghost>{hidden}<input type="hidden" name="what" value="REJECTED" /><input name="note" className="input" placeholder={t("desk.reason")} aria-label={t("desk.reason")} /></ActionForm>
        </div>
      )}
      <ActionForm action={attendanceAction} submit={t("eo.admit")} ghost className="space-y-2 border-t border-slate-100 pt-3">
        {hidden}<input type="hidden" name="what" value="ADMIT_LATE" />
        <input name="note" className="input" placeholder={t("eo.admitWhy")} aria-label={t("eo.admitWhy")} />
      </ActionForm>
      <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3">
        {!p.checked_in_at && <ActionForm action={attendanceAction} submit={t("eo.markAbsent")} ghost>{hidden}<input type="hidden" name="what" value="ABSENT" /></ActionForm>}
        {p.attendance && <ActionForm action={attendanceAction} submit={t("eo.clear")} ghost>{hidden}<input type="hidden" name="what" value="CLEAR" /></ActionForm>}
      </div>
    </Modal>
  );
}

export function SeatTools({ b }: { b: Board }) {
  const { t } = useT();
  const broken = b.rooms.flatMap((r) => r.broken.map((x) => `${r.name} ${x.seat_no}${x.note ? ` (${x.note})` : ""}`));
  return (
    <section className="card space-y-4 print:hidden">
      <div><h2 className="font-semibold">{t("eo.seatTitle")}</h2><p className="text-sm text-slate-600">{t("eo.seatAutoHint")}</p></div>
      <div className="flex flex-wrap gap-3">
        <ActionForm action={seatAllAction} submit={t("eo.seatAuto")}><Slot id={b.slot.id} /></ActionForm>
        <ActionForm action={seatAllAction} submit={t("eo.seatReset")} ghost confirm={t("eo.seatResetAsk")}><Slot id={b.slot.id} /><input type="hidden" name="reset" value="1" /></ActionForm>
      </div>
      <p className="text-sm">{broken.length ? t("eo.broken", { list: broken.join(", ") }) : t("eo.brokenNone")}</p>
      {b.rooms.length > 0 && (
        <details className="text-sm"><summary className="cursor-pointer text-[var(--brand)]">{t("eo.machine")}</summary>
          <ActionForm action={machineAction} submit={t("desk.save")} ghost className="mt-3 flex flex-wrap items-end gap-3">
            <Slot id={b.slot.id} />
            <label>{t("eo.roomSel")}<select name="room" defaultValue={b.slot.room_id ?? undefined} className="input mt-1">{b.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            <label>{t("eo.seatNo")}<input name="seat" type="number" min={1} required className="input mt-1 block !w-24" /></label>
            <label>{t("eo.machineNote")}<input name="note" maxLength={200} className="input mt-1" /></label>
            <label className="flex items-center gap-2 pb-2"><input type="radio" name="usable" value="0" defaultChecked />{t("eo.machineBad")}</label>
            <label className="flex items-center gap-2 pb-2"><input type="radio" name="usable" value="1" />{t("eo.machineOk")}</label>
          </ActionForm>
        </details>
      )}
    </section>
  );
}

export function StaffForm({ b, edit }: { b: Board; edit: boolean }) {
  const { t } = useT();
  return (
    <section className="card space-y-4">
      <div><h2 className="font-semibold">{t("eo.staffTitle")}</h2><p className="text-sm text-slate-600 print:hidden">{t("eo.staffLead")}</p></div>
      {b.staff.length ? (
        <ul className="divide-y divide-slate-100 text-sm">
          {b.staff.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="font-medium">{x.name}</span><span className="badge">{t(`eo.dutyOpt.${x.duty}`)}</span><span className="text-slate-500">{x.room ?? t("eo.allRooms")}</span>
              {edit && <ActionForm action={removeStaffAction} submit={t("eo.remove")} ghost className="ml-auto print:hidden"><Slot id={b.slot.id} /><input type="hidden" name="id" value={x.id} /></ActionForm>}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-slate-600">{t("eo.staffNone")}</p>}
      {edit && b.staff_pool && (
        <ActionForm action={assignStaffAction} submit={t("eo.assign")} className="flex flex-wrap items-end gap-3 text-sm print:hidden">
          <Slot id={b.slot.id} />
          <label>{t("eo.staffPick")}<select name="user" required defaultValue="" className="input mt-1"><option value="" disabled>{t("eo.staffPickNone")}</option>{b.staff_pool.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <label>{t("eo.duty")}<select name="duty" defaultValue="PROCTOR" className="input mt-1">{DUTIES.map((d) => <option key={d} value={d}>{t(`eo.dutyOpt.${d}`)}</option>)}</select></label>
          <label>{t("eo.roomSel")}<select name="room" defaultValue="" className="input mt-1"><option value="">{t("eo.allRooms")}</option>{b.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        </ActionForm>
      )}
    </section>
  );
}

export function SettingsForm({ b }: { b: Board }) {
  const { t } = useT();
  const s = b.settings;
  const [ai, setAi] = useState(!s?.ai_tools ? "task" : s.ai_tools.length ? "list" : "none");
  return (
    <section className="card space-y-4 print:hidden">
      <h2 className="font-semibold">{t("eo.setTitle")}</h2>
      <ActionForm action={saveSettingsAction} submit={t("desk.save")} className="space-y-4 text-sm">
        <Slot id={b.slot.id} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label>{t("eo.parts")}<select name="parts" defaultValue={s?.parts ?? "BOTH"} className="input mt-1">{(["BOTH", "THEORY", "PRACTICAL"] as const).map((x) => <option key={x} value={x}>{t(`eo.partsOpt.${x}`)}</option>)}</select></label>
          <label>{t("eo.late")}<input name="late_minutes" type="number" min={0} max={240} defaultValue={s?.late_minutes ?? ""} className="input mt-1" />
            <small className="text-slate-500">{t("eo.lateHint", { v: b.late_minutes == null ? t("eo.lateNone") : t("eo.lateMin", { n: b.late_minutes }) })}</small></label>
          <label>{t("eo.aiMode")}<select name="ai_mode" value={ai} onChange={(e) => setAi(e.target.value)} className="input mt-1"><option value="task">{t("eo.aiTask")}</option><option value="none">{t("eo.aiNone")}</option><option value="list">{t("eo.aiList")}</option></select></label>
          {ai === "list" && <label>{t("eo.aiHint")}<textarea name="ai_tools" rows={3} defaultValue={s?.ai_tools?.join("\n") ?? ""} className="input mt-1" /></label>}
          <label>{t("eo.res")}<textarea name="resources" rows={3} maxLength={2000} defaultValue={s?.resources ?? ""} className="input mt-1" /></label>
          <label>{t("eo.inst")}<textarea name="instructions" rows={3} maxLength={2000} defaultValue={s?.instructions ?? ""} className="input mt-1" /></label>
        </div>
      </ActionForm>
    </section>
  );
}

export function FormsForm({ b }: { b: Board }) {
  const { t } = useT();
  return (
    <section className="card space-y-4 print:hidden">
      <div><h2 className="font-semibold">{t("eo.formTitle")}</h2><p className="text-sm text-slate-600">{t("eo.formLead")}</p></div>
      {!b.forms!.length ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("eo.formNone")}</p> : (
        <ActionForm action={saveFormsAction} submit={t("eo.saveForms")}>
          <Slot id={b.slot.id} />
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            {b.forms!.map((f) => <label key={f.id} className="flex items-center gap-2"><input type="checkbox" name="forms" value={f.id} defaultChecked={f.assigned} /><span className="badge">{f.framework}</span>{f.code}<span className="text-slate-500">{t("eo.formItems", { n: f.items })}</span></label>)}
          </div>
        </ActionForm>
      )}
    </section>
  );
}

export function CloseForm({ slot }: { slot: string }) {
  const { t } = useT();
  return (
    <ActionForm action={closeSlotAction} submit={t("eo.close")} confirm={t("eo.closeAsk")} className="space-y-3 print:hidden">
      <Slot id={slot} />
      <label className="block text-sm">{t("eo.closeNote")}<textarea name="note" rows={2} maxLength={1000} className="input mt-1" /></label>
    </ActionForm>
  );
}
export function ReopenForm({ slot }: { slot: string }) {
  const { t } = useT();
  return (
    <ActionForm action={reopenSlotAction} submit={t("eo.reopen")} ghost className="space-y-3 print:hidden">
      <Slot id={slot} />
      <label className="block text-sm">{t("eo.reopenWhy")}<input name="note" className="input mt-1" /></label>
    </ActionForm>
  );
}
