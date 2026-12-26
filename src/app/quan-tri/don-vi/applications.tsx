"use client";
import { useState } from "react";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge, vnDate } from "@/components/fields";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { decideApplicationAction } from "@/lib/partner/actions";

export type Application = {
  id: string; kind: string; payload: Record<string, string>; status: string; submitted_at: string; submitted_by: string | null; org_name: string | null; decided_at: string | null; decision_note: string | null;
};
const LABEL: Record<string, MessageKey> = {
  org_type: "pt.fType", province_name: "pt.fProvince", address: "pt.fAddress", tax_code: "pt.fTax", contact_name: "pt.fContactName", contact_email: "pt.fContactEmail", contact_phone: "pt.fContactPhone",
  legal_representative_name: "pt.fLegal", legal_representative_title: "pt.fLegalTitle", safety_officer_name: "pt.fSafety", safety_officer_phone: "pt.fSafetyPhone", seats: "pt.fSeats", note: "pt.note",
};

export function Applications({ rows }: { rows: Application[] }) {
  const { t } = useT();
  const waiting = rows.filter((r) => r.status === "PENDING"), decided = rows.filter((r) => r.status !== "PENDING");
  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">{t("pt.admApps")}{waiting.length > 0 && <> <Badge tone="warn">{waiting.length}</Badge></>}</h2>
      {!waiting.length && <p className="text-sm text-slate-500">{t("pt.admAppsNone")}</p>}
      {waiting.map((a) => <Card key={a.id} a={a} />)}
      {decided.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-slate-600">{t("pt.admDecided")} ({decided.length})</summary>
          {decided.map((a) => <p key={a.id} className="mt-2">{a.payload.name} · {t(`pt.k${a.kind}` as MessageKey)} · <Badge tone={a.status === "APPROVED" ? "good" : "bad"}>{t(a.status === "APPROVED" ? "pt.approved" : a.status === "REJECTED" ? "pt.rejected" : "pt.withdrawn")}</Badge> {vnDate(a.decided_at)} {a.decision_note}</p>)}
        </details>
      )}
    </section>
  );
}

function Card({ a }: { a: Application }) {
  const { t } = useT();
  const [decision, setDecision] = useState("APPROVED");
  return (
    <div className="rounded-lg border border-slate-200 p-4 text-sm">
      <p><b>{a.payload.name}</b> <Badge>{t(`pt.k${a.kind}` as MessageKey)}</Badge> {a.org_name && <span className="text-slate-500">{a.org_name}</span>}</p>
      <p className="text-slate-500">{t("pt.by", { email: a.submitted_by ?? "" })} · {vnDate(a.submitted_at)}</p>
      <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {Object.entries(LABEL).filter(([k]) => a.payload[k]).map(([k, l]) => (
          <div key={k} className="flex gap-2"><dt className="shrink-0 text-slate-500">{t(l)}:</dt><dd className="min-w-0 break-words">{k === "org_type" ? t(`pt.t${a.payload[k]}` as MessageKey) : a.payload[k]}</dd></div>
        ))}
      </dl>
      <ActionForm action={decideApplicationAction} submit={t(decision === "APPROVED" ? "pt.approve" : "pt.reject")} className="mt-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={a.id} />
        <select name="decision" aria-label={t("pt.status")} value={decision} onChange={(e) => setDecision(e.target.value)} className="input !w-auto"><option value="APPROVED">{t("pt.approve")}</option><option value="REJECTED">{t("pt.reject")}</option></select>
        <input name="note" aria-label={t("pt.rejectWhy")} placeholder={t("pt.rejectWhy")} required={decision === "REJECTED"} minLength={decision === "REJECTED" ? 5 : undefined} className="input !w-auto min-w-0 flex-1" />
      </ActionForm>
    </div>
  );
}
