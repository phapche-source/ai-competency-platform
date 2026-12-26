"use client";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Area, Badge, Field, FRAMEWORKS, Pick, Ticks, vnDate } from "@/components/fields";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { applyAction, cancelInviteAction, inviteAction, saveContractAction, saveOrgProfileAction, saveQuotaAction, setMemberAction } from "@/lib/partner/actions";
import { ORG_TYPES, type Contract, type Org, type People, type Quota } from "@/lib/partner/types";

type Area = "admin" | "portal";

/** Application for a school, a campus or a venue. */
export function ApplyForm({ kind }: { kind: "SCHOOL" | "CAMPUS" | "EXAM_CENTER" }) {
  const { t } = useT();
  const school = kind === "SCHOOL";
  return (
    <ActionForm action={applyAction} submit={t("pt.applySend")} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="kind" value={kind} />
      <Field className="sm:col-span-2" name="name" required label={t(school ? "pt.fName" : kind === "CAMPUS" ? "pt.fNameCampus" : "pt.fNameCenter")} />
      {school && <Pick name="org_type" required label={t("pt.fType")} empty={t("pt.choose")} options={ORG_TYPES.map((x) => ({ value: x, label: t(`pt.t${x}` as MessageKey) }))} />}
      <Field name="province_name" label={t("pt.fProvince")} />
      <Field className="sm:col-span-2" name="address" required label={t("pt.fAddress")} />
      {!school && <Field name="contact_name" label={t("pt.fContactName")} />}
      <Field name="contact_phone" required type="tel" label={t("pt.fContactPhone")} />
      <Field name="contact_email" required={school} type="email" label={t("pt.fContactEmail")} />
      {kind === "EXAM_CENTER" && <Field name="seats" type="number" min={1} label={t("pt.fSeats")} />}
      {school && <>
        <Field name="tax_code" label={t("pt.fTax")} />
        <Field name="legal_representative_name" label={t("pt.fLegal")} />
        <Field name="legal_representative_title" label={t("pt.fLegalTitle")} />
        <p className="text-xs text-slate-500 sm:col-span-2">{t("pt.fSafetyNote")}</p>
        <Field name="safety_officer_name" label={t("pt.fSafety")} />
        <Field name="safety_officer_phone" type="tel" label={t("pt.fSafetyPhone")} />
      </>}
      <Area className="sm:col-span-2" name="note" maxLength={300} label={t("pt.note")} />
    </ActionForm>
  );
}

export function OrgProfileForm({ org, area, notes }: { org: Org; area: Area; notes?: string | null }) {
  const { t } = useT();
  const v = (k: keyof Org) => (org[k] as string | null) ?? "";
  return (
    <ActionForm action={saveOrgProfileAction} submit={t("pt.save")} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="area" value={area} /><input type="hidden" name="id" value={org.id} />
      {area === "admin" && <>
        <Field name="name" required label={t("pt.fName")} defaultValue={org.name} />
        <Pick name="org_type" label={t("pt.fType")} empty={t("pt.choose")} defaultValue={v("org_type")} options={ORG_TYPES.map((x) => ({ value: x, label: t(`pt.t${x}` as MessageKey) }))} />
      </>}
      <Field name="province_name" label={t("pt.fProvince")} defaultValue={v("province_name")} />
      <Field name="tax_code" label={t("pt.fTax")} defaultValue={v("tax_code")} />
      <Field className="sm:col-span-2" name="address" label={t("pt.fAddress")} defaultValue={v("address")} />
      <Field name="contact_email" type="email" label={t("pt.fContactEmail")} defaultValue={v("contact_email")} />
      <Field name="contact_phone" type="tel" label={t("pt.fContactPhone")} defaultValue={v("contact_phone")} />
      <Field name="legal_representative_name" label={t("pt.fLegal")} defaultValue={v("legal_representative_name")} />
      <Field name="legal_representative_title" label={t("pt.fLegalTitle")} defaultValue={v("legal_representative_title")} />
      <Field name="legal_representative_email" type="email" label={t("pt.fLegalEmail")} defaultValue={v("legal_representative_email")} />
      <Field name="legal_representative_phone" type="tel" label={t("pt.fLegalPhone")} defaultValue={v("legal_representative_phone")} />
      <Field name="safety_officer_name" label={t("pt.fSafety")} defaultValue={v("safety_officer_name")} hint={t("pt.fSafetyNote")} />
      <Field name="safety_officer_phone" type="tel" label={t("pt.fSafetyPhone")} defaultValue={v("safety_officer_phone")} />
      <Field name="safety_officer_email" type="email" label={t("pt.fSafetyEmail")} defaultValue={v("safety_officer_email")} />
      {area === "admin" && <Area className="sm:col-span-2" name="notes" label={t("pt.note")} defaultValue={notes ?? ""} />}
    </ActionForm>
  );
}

const CONTRACT_TONE: Record<string, "good" | "warn" | "bad" | "plain"> = { ACTIVE: "good", DRAFT: "plain", SUSPENDED: "warn", TERMINATED: "bad", EXPIRED: "warn" };

function ContractForm({ org, c }: { org: string; c?: Contract }) {
  const { t } = useT();
  return (
    <ActionForm action={saveContractAction} submit={t("pt.save")} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="org_id" value={org} /><input type="hidden" name="id" value={c?.id ?? ""} />
      <Field name="contract_code" required maxLength={60} label={t("pt.cCode")} defaultValue={c?.contract_code} />
      <Field name="title" label={t("pt.cTitle")} defaultValue={c?.title ?? ""} />
      <Field name="start_date" type="date" required label={t("pt.from")} defaultValue={c?.start_date} />
      <Field name="end_date" type="date" required label={t("pt.to")} defaultValue={c?.end_date} />
      <Field name="signed_date" type="date" label={t("pt.cSigned")} defaultValue={c?.signed_date ?? ""} />
      <Pick name="status" label={t("pt.status")} defaultValue={c?.status === "EXPIRED" ? "ACTIVE" : c?.status ?? "DRAFT"} options={["DRAFT", "ACTIVE", "SUSPENDED", "TERMINATED"].map((x) => ({ value: x, label: t(`pt.cs${x}` as MessageKey) }))} />
      <Ticks className="sm:col-span-2" name="frameworks" label={t("pt.cScope")} options={FRAMEWORKS} checked={c?.frameworks} />
      <Field className="sm:col-span-2" name="document_ref" maxLength={500} label={t("pt.cDoc")} defaultValue={c?.document_ref ?? ""} />
      <Area className="sm:col-span-2" name="note" label={t("pt.note")} defaultValue={c?.note ?? ""} />
    </ActionForm>
  );
}

export function Contracts({ org, rows, editable }: { org: string; rows: Contract[]; editable?: boolean }) {
  const { t } = useT();
  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">{t("pt.contracts")}</h2>
      <p className="text-xs text-slate-500">{t("pt.cRule")}</p>
      {!rows.length && <p className="text-sm text-slate-500">{t("pt.none")}</p>}
      {rows.map((c) => {
        const head = (
          <span className="inline-flex flex-wrap items-center gap-2 text-sm">
            <b>{c.contract_code}</b>{c.title}<Badge tone={CONTRACT_TONE[c.status]}>{t(`pt.cs${c.status}` as MessageKey)}</Badge>
            <span>{c.frameworks.join(", ")}</span><span className="text-slate-500">{vnDate(c.start_date)} – {vnDate(c.end_date)}</span>
          </span>
        );
        return editable
          ? <details key={c.id} className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer">{head}</summary><div className="mt-3"><ContractForm org={org} c={c} /></div></details>
          : <div key={c.id} className="rounded-lg border border-slate-200 p-3">{head}</div>;
      })}
      {editable && <details className="rounded-lg border border-dashed border-slate-300 p-3"><summary className="cursor-pointer text-sm font-semibold text-[var(--brand)]">{t("pt.contractNew")}</summary><div className="mt-3"><ContractForm org={org} /></div></details>}
    </section>
  );
}

export function Quotas({ org, rows, editable }: { org: string; rows: Quota[]; editable?: boolean }) {
  const { t } = useT();
  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">{t("pt.quotas")}</h2>
      <p className="text-xs text-slate-500">{t("pt.qNote")}</p>
      {!rows.length && <p className="text-sm text-slate-500">{t("pt.none")}</p>}
      {rows.map((q) => (
        <div key={q.id} className={`rounded-lg border border-slate-200 p-3 text-sm ${q.is_active ? "" : "opacity-60"}`}>
          <div className="flex flex-wrap items-center gap-2">
            <b>{t(`pt.q${q.kind}` as MessageKey)}</b><span>{q.framework_code ?? t("pt.unlimited")}</span>
            <span className="text-slate-500">{vnDate(q.valid_from)} – {vnDate(q.valid_to)}</span>
            <Badge tone={q.used >= q.seats ? "bad" : q.used >= q.seats * 0.8 ? "warn" : "good"}>{t("pt.qUsed", { used: q.used, seats: q.seats })}</Badge>
            {editable && (
              <ActionForm action={saveQuotaAction} submit={t(q.is_active ? "pt.stop" : "pt.resume")} ghost className="ml-auto flex items-center gap-2">
                <input type="hidden" name="id" value={q.id} /><input type="hidden" name="is_active" value={q.is_active ? "0" : "1"} />
              </ActionForm>
            )}
          </div>
          {q.note && <p className="mt-1 text-slate-500">{q.note}</p>}
        </div>
      ))}
      {editable && (
        <details className="rounded-lg border border-dashed border-slate-300 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--brand)]">{t("pt.quotaNew")}</summary>
          <ActionForm action={saveQuotaAction} submit={t("pt.save")} className="mt-3 grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="org_id" value={org} />
            <Pick name="kind" label={t("pt.qKind")} options={["QUOTA", "LICENSE"].map((x) => ({ value: x, label: t(`pt.q${x}` as MessageKey) }))} />
            <Pick name="framework_code" label={t("pt.framework")} empty={t("pt.unlimited")} options={FRAMEWORKS} />
            <Field name="seats" type="number" min={1} required label={t("pt.qSeats")} />
            <Field name="valid_from" type="date" label={t("pt.from")} />
            <Field name="valid_to" type="date" required label={t("pt.to")} />
            <Field name="note" label={t("pt.note")} />
          </ActionForm>
        </details>
      )}
    </section>
  );
}

export function PeoplePanel({ org, people, area, canEdit }: { org: string; people: People; area: Area; canEdit: boolean }) {
  const { t } = useT();
  const hidden = <input type="hidden" name="area" value={area} />;
  return (
    <section className="card space-y-4">
      <h2 className="font-semibold">{t("pt.people")}</h2>
      <p className="text-xs text-slate-500">{t("pt.roleNote")}</p>
      <ul className="divide-y divide-slate-100 text-sm">
        {people.members.map((m) => {
          const admin = m.partner_role === "PARTNER_ADMIN";
          return (
            <li key={m.user_id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 break-all font-medium">{m.name ? `${m.name} · ` : ""}{m.email}</span>
              <Badge tone={m.is_active ? "good" : "plain"}>{m.is_active ? t(`pt.r${m.partner_role}` as MessageKey) : t("pt.inactive")}</Badge>
              {canEdit && (
                <span className="ml-auto flex flex-wrap gap-2">
                  {m.is_active && <ActionForm action={setMemberAction} submit={t(admin ? "pt.makeStaff" : "pt.makeAdmin")} ghost>{hidden}<input type="hidden" name="user_id" value={m.user_id} /><input type="hidden" name="role" value={admin ? "PARTNER_STAFF" : "PARTNER_ADMIN"} /><input type="hidden" name="active" value="1" /></ActionForm>}
                  <ActionForm action={setMemberAction} submit={t(m.is_active ? "pt.lock" : "pt.unlock")} ghost>{hidden}<input type="hidden" name="user_id" value={m.user_id} /><input type="hidden" name="role" value={m.partner_role} /><input type="hidden" name="active" value={m.is_active ? "0" : "1"} /></ActionForm>
                </span>
              )}
            </li>
          );
        })}
        {!people.members.length && <li className="py-2 text-slate-500">{t("pt.none")}</li>}
      </ul>
      {people.invites.length > 0 && (
        <div className="text-sm">
          <h3 className="font-medium">{t("pt.invited")}</h3>
          {people.invites.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-2 py-1.5">
              <span className="break-all">{i.email}</span><Badge>{t(`pt.r${i.partner_role}` as MessageKey)}</Badge>
              {canEdit && <ActionForm action={cancelInviteAction} submit={t("pt.cancelInvite")} ghost className="ml-auto">{hidden}<input type="hidden" name="id" value={i.id} /></ActionForm>}
            </div>
          ))}
        </div>
      )}
      {canEdit && (
        <ActionForm action={inviteAction} submit={t("pt.invite")} className="grid items-end gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
          {hidden}{area === "admin" && <input type="hidden" name="org_id" value={org} />}
          <Field name="email" type="email" required label={t("pt.inviteEmail")} />
          <Pick name="role" label={t("pt.inviteRole")} options={["PARTNER_STAFF", "PARTNER_ADMIN"].map((x) => ({ value: x, label: t(`pt.r${x}` as MessageKey) }))} />
          <p className="text-xs text-slate-500 sm:col-span-2">{t("pt.inviteNote")}</p>
        </ActionForm>
      )}
    </section>
  );
}
