import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { saveComplianceAction } from "../actions";
import { DATA_VIEW } from "../shared";

type Row = { id: string; document_title: string; document_type: string | null; version: string | null; effective_from: string | null; obligations: string | null; status: string; review_due_at: string | null; notes: string | null };
const STATUS = ["PENDING_LEGAL_INPUT", "IN_REVIEW", "COMPLIANT", "ACTION_NEEDED"];

/** Legal register. The content comes from the company's lawyer; the system only keeps it, shows gaps and review dates. */
export default async function Page() {
  await requireRole(DATA_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("vthrive_compliance_register_list");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const rows = data as Row[];
  const waiting = rows.filter((r) => r.status === "PENDING_LEGAL_INPUT").length;
  const st = (s: string) => { const k = `sx.cpSt.${s}` as MessageKey, v = t(k); return v === k ? s : v; };
  const form = (r?: Row) => (
    <ActionForm action={saveComplianceAction} submit={t("sx.save")}>
      <input type="hidden" name="id" value={r?.id ?? ""} />
      <label className="block">{t("sx.cpDoc")}<input name="document_title" required defaultValue={r?.document_title} className="input mt-1" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>{t("sx.cpNumber")}<input name="version" defaultValue={r?.version ?? ""} className="input mt-1" /></label>
        <label>{t("sx.cpFrom")}<input name="effective_from" type="date" defaultValue={r?.effective_from ?? ""} className="input mt-1" /></label>
        <label>{t("sx.status")}<select name="status" defaultValue={r?.status ?? STATUS[0]} className="input mt-1">{STATUS.map((s) => <option key={s} value={s}>{st(s)}</option>)}</select></label>
        <label>{t("sx.cpReview")}<input name="review_due_at" type="date" defaultValue={r?.review_due_at ?? ""} className="input mt-1" /></label>
      </div>
      <label className="block">{t("sx.cpDuties")}<textarea name="obligations" rows={5} defaultValue={r?.obligations ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sx.note")}<input name="notes" defaultValue={r?.notes ?? ""} className="input mt-1" /></label>
    </ActionForm>
  );
  return (
    <div className="space-y-5">
      <PageHead title={t("sx.cpTitle")} lead={t("sx.cpLead", { n: waiting, all: rows.length })}><Modal label={t("sx.add")} title={t("sx.add")}>{form()}</Modal></PageHead>
      <Table empty={!rows.length && t("sx.none")} head={[t("sx.cpDoc"), t("sx.cpDuties"), t("sx.status"), t("sx.cpReview"), ""]}>
        {rows.map((r) => {
          const late = r.review_due_at && new Date(r.review_due_at) < new Date();
          return (
            <tr key={r.id}><td><b>{r.document_title}</b><div className="text-xs text-slate-500">{[r.version, r.effective_from && dayVn(r.effective_from, locale)].filter(Boolean).join(" · ")}</div></td><td className="max-w-sm whitespace-pre-wrap text-xs">{r.obligations ?? r.notes}</td>
              <td><Badge tone={r.status === "COMPLIANT" ? "green" : r.status === "ACTION_NEEDED" ? "red" : "amber"}>{st(r.status)}</Badge></td><td className="text-xs">{dayVn(r.review_due_at, locale)}{late && <div><Badge tone="red">{t("sx.late")}</Badge></div>}</td><td><Modal label={t("sx.edit")} title={r.document_title}>{form(r)}</Modal></td></tr>
          );
        })}
      </Table>
    </div>
  );
}
