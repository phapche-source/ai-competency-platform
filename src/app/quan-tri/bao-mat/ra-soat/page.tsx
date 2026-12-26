import Link from "next/link";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn, whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { closeReviewAction, decideReviewAction, startReviewAction } from "../actions";
import { SECURITY_ADMIN, SECURITY_VIEW } from "../shared";

type Data = {
  next_due: string | null;
  reviews: { id: string; name: string; due_at: string; created_at: string; closed_at: string | null; note: string | null; total: number; decided: number; revoked: number; late: boolean }[];
  items: { id: string; user_id: string; email: string; name: string | null; role: string; scope: string | null; decision: string | null; note: string | null; decided_at: string | null; decided_by: string | null; last_sign_in: string | null }[] | null;
};

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const me = await requireRole(SECURITY_VIEW);
  const [{ id }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_access_reviews", { p_id: id && UUID.test(id) ? id : null });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { reviews, items, next_due } = data as Data;
  const edit = hasAnyRole(me, [...SECURITY_ADMIN, "DPO"]);
  const current = reviews.find((r) => r.id === id);
  const open = reviews.some((r) => !r.closed_at);
  if (current && items) {
    return (
      <div className="space-y-5">
        <Link className="text-sm text-[var(--brand)] underline" href="/quan-tri/bao-mat/ra-soat">{t("common.back")}</Link>
        <PageHead title={current.name} lead={t("sx.rvProgress", { n: current.decided, all: current.total, off: current.revoked, date: dayVn(current.due_at, locale) })}>
          <a className="btn-ghost" href={`/quan-tri/bao-mat/ra-soat/csv?id=${current.id}`}>{t("sx.export")}</a>
        </PageHead>
        {current.closed_at && <p className="card text-sm">{t("sx.rvClosedAt", { date: whenVn(current.closed_at, locale) })} {current.note}</p>}
        <Table empty={!items.length && t("sx.none")} head={[t("sx.who"), t("sx.acRole"), t("sx.lastSignIn"), t("sx.rvDecision"), ""]}>
          {items.map((i) => (
            <tr key={i.id}>
              <td><b>{i.name ?? i.email}</b>{i.name && <div className="text-xs text-slate-500">{i.email}</div>}</td>
              <td>{t(`adm.role.${i.role}` as MessageKey)} {i.scope && <Badge>{i.scope}</Badge>}</td>
              <td className="text-xs">{whenVn(i.last_sign_in, locale)}</td>
              <td>{i.decision ? <><Badge tone={i.decision === "KEEP" ? "green" : "red"}>{t(i.decision === "KEEP" ? "sx.rvKeep" : "sx.rvRevoke")}</Badge><div className="text-xs text-slate-500">{i.decided_by}{i.note && ` · ${i.note}`}</div></> : <Badge tone="amber">{t("sx.rvPending")}</Badge>}</td>
              <td>{edit && !current.closed_at && i.decision !== "REVOKE" && (i.user_id === me.id ? <span className="text-xs text-slate-500">{t("sx.rvSelf")}</span> : (
                <div className="flex gap-3">
                  {!i.decision && <ActionForm action={decideReviewAction} submit={t("sx.rvKeep")} ghost className="flex items-center gap-2"><input type="hidden" name="id" value={i.id} /><input type="hidden" name="decision" value="KEEP" /></ActionForm>}
                  {hasAnyRole(me, SECURITY_ADMIN) && <Modal label={t("sx.rvRevoke")} title={`${t("sx.rvRevoke")}: ${i.email}`} danger>
                    <ActionForm action={decideReviewAction} submit={t("sx.rvRevoke")}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="decision" value="REVOKE" /><label className="block">{t("sx.reason")}<input name="note" className="input mt-1" /></label></ActionForm>
                  </Modal>}
                </div>
              ))}</td>
            </tr>
          ))}
        </Table>
        {edit && !current.closed_at && (
          <section className="card text-sm">
            <ActionForm action={closeReviewAction} submit={t("sx.rvClose")} confirm={t("sx.rvCloseConfirm")}>
              <input type="hidden" name="id" value={current.id} />
              <label className="block">{t("sx.rvCloseNote")}<textarea name="note" rows={2} className="input mt-1" /></label>
            </ActionForm>
          </section>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <PageHead title={t("sx.rvTitle")} lead={t("sx.rvLead")} />
      {!open && next_due && <p className="card text-sm">{t("sx.rvNext", { date: dayVn(next_due, locale) })}</p>}
      {edit && !open && (
        <section className="card text-sm">
          <ActionForm action={startReviewAction} submit={t("sx.rvStart")} className="flex flex-wrap items-end gap-3">
            <label className="grow">{t("sx.rvName")}<input name="name" required minLength={3} className="input mt-1" placeholder={t("sx.rvNamePh")} /></label>
            <label>{t("sx.rvDue")}<input name="due" type="date" required className="input mt-1" /></label>
          </ActionForm>
        </section>
      )}
      <Table empty={!reviews.length && t("sx.rvNone")} head={[t("sx.rvName"), t("sx.rvDue"), t("sx.rvDone"), t("sx.rvRevoked"), t("sx.status")]}>
        {reviews.map((r) => (
          <tr key={r.id}><td><Link className="font-medium text-[var(--brand)] underline" href={`?id=${r.id}`}>{r.name}</Link></td><td>{dayVn(r.due_at, locale)}</td><td>{r.decided}/{r.total}</td><td>{r.revoked}</td>
            <td>{r.closed_at ? <Badge tone="green">{t("sx.rvClosed")}</Badge> : <Badge tone={r.late ? "red" : "amber"}>{t(r.late ? "sx.late" : "sx.rvOpen")}</Badge>}</td></tr>
        ))}
      </Table>
    </div>
  );
}
