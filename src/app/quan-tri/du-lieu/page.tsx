import Link from "next/link";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn } from "@/lib/when";
import { ActionForm } from "../action-form";
import { Modal } from "../modal";
import { Badge, PageHead, Table } from "../ui";
import { answerRequestAction } from "./actions";
import { DATA_VIEW } from "./shared";

export async function generateMetadata() {
  return { title: `${(await getT()).t("sx.navData")} · V-THRIVE` };
}

type Row = {
  id: string; kind: string; consent_type: string | null; detail: string | null; status: string; created_at: string; reply_due_at: string; due_at: string;
  first_reply_at: string | null; closed_at: string | null; answer: string | null; email: string | null; name: string | null; handler: string | null; late: boolean; bookings: string | null;
};

export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  await requireRole(DATA_VIEW);
  const [{ v }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const closed = v === "xong";
  const { data, error } = await supabase.rpc("app_data_requests", { p_open: !closed });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const rows = data as Row[];
  return (
    <div className="space-y-5">
      <PageHead title={t("sx.rqTitle")} lead={t("sx.rqLead")}>
        <Link className="btn-ghost" href={closed ? "?" : "?v=xong"}>{t(closed ? "sx.rqOpen" : "sx.rqClosed")}</Link>
      </PageHead>
      <Table empty={!rows.length && t(closed ? "sx.none" : "sx.rqNone")} head={[t("sx.who"), t("sx.rqWhat"), t("sx.rqDue"), t("sx.status"), ""]}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td><b>{r.name ?? r.email}</b><div className="text-xs text-slate-500">{r.email}{r.bookings && ` · ${r.bookings}`}</div></td>
            <td className="max-w-md"><b>{t(`cs.kind.${r.kind}` as MessageKey)}</b>{r.consent_type && <div>{t(`cs.type.${r.consent_type}` as MessageKey)}</div>}{r.detail && <div className="whitespace-pre-wrap text-slate-600">{r.detail}</div>}{r.answer && <div className="mt-1 whitespace-pre-wrap rounded bg-slate-50 px-2 py-1 text-xs">{r.answer}</div>}</td>
            <td className="whitespace-nowrap text-xs">{!r.first_reply_at && !r.closed_at && <div>{t("sx.rqReplyBy", { date: dayVn(r.reply_due_at, locale) })}</div>}<div>{t("sx.rqDoneBy", { date: dayVn(r.due_at, locale) })}</div>{r.late && <Badge tone="red">{t("sx.late")}</Badge>}</td>
            <td><Badge tone={r.status === "DONE" ? "green" : r.status === "NEW" ? "amber" : "grey"}>{t(`cs.st.${r.status}` as MessageKey)}</Badge>{r.handler && <div className="text-xs text-slate-500">{r.handler}</div>}</td>
            <td>{!r.closed_at && (
              <Modal label={t("sx.rqAnswer")} title={t("sx.rqAnswer")}>
                <ActionForm action={answerRequestAction} submit={t("sx.save")}>
                  <input type="hidden" name="id" value={r.id} />
                  {(r.kind === "DELETE" || r.kind === "WITHDRAW") && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{t("sx.rqDeleteHint")} <Link className="underline" href="/quan-tri/luu-tru-anh">{t("ret.nav")}</Link></p>}
                  <label className="block">{t("sx.status")}<select name="status" className="input mt-1" defaultValue="DONE">{["IN_PROGRESS", "DONE", "REJECTED"].map((s) => <option key={s} value={s}>{t(`cs.st.${s}` as MessageKey)}</option>)}</select></label>
                  <label className="block">{t("sx.rqText")}<textarea name="answer" required minLength={5} rows={4} className="input mt-1" defaultValue={r.answer ?? ""} /></label>
                </ActionForm>
              </Modal>
            )}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
