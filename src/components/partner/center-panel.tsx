"use client";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge, Field, Pick, vnDate } from "@/components/fields";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { saveCheckAction, saveProctorAction, saveRoomAction, setCenterActiveAction, signCenterAction } from "@/lib/partner/actions";
import type { CenterCard } from "@/lib/partner/types";

type Room = CenterCard["rooms"][number];

/** One venue: rooms and equipment, invigilators, readiness list, signature. Staff also open and close it. */
export function CenterPanel({ c, area, canEdit }: { c: CenterCard; area: "admin" | "portal"; canEdit: boolean }) {
  const { t, locale } = useT();
  const required = c.checks.filter((x) => x.required);
  const done = required.filter((x) => x.result === "PASS" || (x.code === "CHILD_SAFETY" && x.result === "NA")).length;
  const hidden = <><input type="hidden" name="area" value={area} /><input type="hidden" name="center_id" value={c.id} /></>;
  const roomForm = (r?: Room) => (
    <ActionForm action={saveRoomAction} submit={t("pt.save")} className="mt-3 grid gap-3 sm:grid-cols-3">
      {hidden}<input type="hidden" name="id" value={r?.id ?? ""} />
      <Field name="name" required maxLength={100} label={t("pt.rName")} defaultValue={r?.name} />
      <Field name="capacity" type="number" min={1} max={1000} required label={t("pt.rCap")} defaultValue={r?.capacity} />
      <Field name="computer_count" type="number" min={0} label={t("pt.rPc")} defaultValue={r?.computer_count} />
      <Field name="spare_computers" type="number" min={0} label={t("pt.rSpare")} defaultValue={r?.equipment.spare_computers} />
      <Field name="cameras" type="number" min={0} label={t("pt.rCam")} defaultValue={r?.equipment.cameras} />
      <Field name="network_mbps" type="number" min={0} label={t("pt.rNet")} defaultValue={r?.equipment.network_mbps} />
      <Field name="accessible_seats" type="number" min={0} label={t("pt.rAccess")} defaultValue={r?.equipment.accessible_seats} />
      <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="ups" defaultChecked={r?.equipment.ups} />{t("pt.rUps")}</label>
    </ActionForm>
  );

  return (
    <div className="space-y-5">
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold text-[var(--navy)]">{c.name}</h2>
          <Badge tone={c.is_active ? "good" : "warn"}>{t(c.is_active ? "pt.cOpen" : "pt.cClosed")}</Badge>
          {area === "admin" && <ActionForm action={setCenterActiveAction} submit={t(c.is_active ? "pt.cCloseBtn" : "pt.cOpenBtn")} ghost className="ml-auto text-right">{hidden}<input type="hidden" name="active" value={c.is_active ? "0" : "1"} /></ActionForm>}
        </div>
        <p className="text-sm text-slate-600">{c.address}{c.phone ? ` · ${c.phone}` : ""}</p>
        <p className="text-sm text-slate-500">{c.owner_name ? t("pt.cOwner", { name: c.owner_name }) : t("pt.cOwn")}</p>
      </section>

      <section className="card space-y-3">
        <h3 className="font-semibold">{t("pt.rooms")}</h3>
        {!c.rooms.length && <p className="text-sm text-slate-500">{t("pt.none")}</p>}
        {c.rooms.map((r) => {
          const head = (
            <span className="text-sm"><b>{r.name}</b> · {t("pt.rCap")}: {r.capacity} · {t("pt.rPc")}: {r.computer_count}{r.computer_count < r.capacity && <> <Badge tone="warn">{t("pt.rLowPc")}</Badge></>}</span>
          );
          return canEdit
            ? <details key={r.id} className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer">{head}</summary>{roomForm(r)}</details>
            : <div key={r.id} className="rounded-lg border border-slate-200 p-3">{head}</div>;
        })}
        {canEdit && <details className="rounded-lg border border-dashed border-slate-300 p-3"><summary className="cursor-pointer text-sm font-semibold text-[var(--brand)]">{t("pt.roomNew")}</summary>{roomForm()}</details>}
      </section>

      <section className="card space-y-3">
        <h3 className="font-semibold">{t("pt.proctors")}</h3>
        {!c.proctors.some((p) => p.is_active) && <p className="text-sm text-slate-500">{t("pt.none")}</p>}
        {c.proctors.filter((p) => p.is_active).map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-2 text-sm">
            <b>{p.full_name}</b><Badge>{t(`pt.d${p.duty}` as MessageKey)}</Badge><span className="text-slate-500">{[p.phone, p.email].filter(Boolean).join(" · ")}</span>
            {p.trained_on ? <span className="text-slate-500">{t("pt.pTrained")}: {vnDate(p.trained_on)}</span> : <Badge tone="warn">{t("pt.pNotTrained")}</Badge>}
            {canEdit && <ActionForm action={saveProctorAction} submit={t("pt.pRemove")} ghost className="ml-auto">{hidden}<input type="hidden" name="id" value={p.id} /><input type="hidden" name="is_active" value="0" /></ActionForm>}
          </div>
        ))}
        {canEdit && (
          <details className="rounded-lg border border-dashed border-slate-300 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-[var(--brand)]">{t("pt.proctorNew")}</summary>
            <ActionForm action={saveProctorAction} submit={t("pt.save")} className="mt-3 grid gap-3 sm:grid-cols-3">
              {hidden}
              <Field name="full_name" required maxLength={120} label={t("pt.pName")} />
              <Field name="phone" type="tel" maxLength={30} label={t("pt.pPhone")} />
              <Field name="email" type="email" label={t("pt.inviteEmail")} />
              <Pick name="duty" label={t("pt.pDuty")} defaultValue="PROCTOR" options={["LEAD", "PROCTOR", "TECHNICIAN"].map((x) => ({ value: x, label: t(`pt.d${x}` as MessageKey) }))} />
              <Field name="trained_on" type="date" label={t("pt.pTrained")} />
            </ActionForm>
          </details>
        )}
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">{t("pt.ready")}</h3>
          <Badge tone={done === required.length ? "good" : "warn"}>{t("pt.readyCount", { done, all: required.length })}</Badge>
        </div>
        <p className="text-sm">{c.signoff ? t("pt.signed", { at: vnDate(c.signoff.signed_at), by: c.signoff.signed_by ?? "", until: vnDate(c.signoff.valid_until) }) : t("pt.notSigned")}</p>
        <ul className="divide-y divide-slate-100">
          {c.checks.map((k) => (
            <li key={k.code} className="py-3 text-sm">
              <div className="flex flex-wrap items-start gap-2">
                <span className="min-w-0 flex-1">{locale === "vi" ? k.title_vi : k.title_en}{k.required && <span className="text-slate-400"> ({t("pt.required")})</span>}{k.note && <span className="block text-slate-500">{k.note}</span>}</span>
                {k.result && <Badge tone={k.result === "PASS" ? "good" : k.result === "FAIL" ? "bad" : "plain"}>{t(`pt.k${k.result}`)}</Badge>}
              </div>
              {canEdit && (
                <ActionForm key={`${k.code}-${k.result}`} action={saveCheckAction} submit={t("pt.save")} ghost className="mt-2 flex flex-wrap items-end gap-2">
                  {hidden}<input type="hidden" name="code" value={k.code} />
                  <select name="result" aria-label={t("pt.status")} defaultValue={k.result ?? "PASS"} className="input !w-auto">{(["PASS", "FAIL", "NA"] as const).map((x) => <option key={x} value={x}>{t(`pt.k${x}`)}</option>)}</select>
                  <input name="note" maxLength={500} aria-label={t("pt.kNote")} placeholder={t("pt.kNote")} defaultValue={k.note ?? ""} className="input !w-auto min-w-0 flex-1" />
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
        {area === "admin" && (
          <ActionForm action={signCenterAction} submit={t("pt.signBtn")} className="grid items-end gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
            {hidden}
            <Field name="valid_until" type="date" required label={t("pt.signUntil")} />
            <Field name="note" label={t("pt.note")} />
            <p className="text-xs text-slate-500 sm:col-span-2">{t("pt.signNote")}</p>
          </ActionForm>
        )}
      </section>
    </div>
  );
}
