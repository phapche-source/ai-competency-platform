import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { formatExamDate, formatVnd, type BookingCard } from "@/lib/booking/types";
import { portalUrl } from "@/lib/email/booking-emails";
import { emailEnabled } from "@/lib/email/resend";
import { ActionForm } from "../action-form";
import { refundDoneAction } from "./actions";
import { ConfirmForm, ResendForm, WebhookSecret } from "./forms";

type CreditEvent = { id: string; bank_txn_ref: string; amount_vnd: number; content: string; payer_name: string | null; received_at: string | null; result: string; booking_code: string | null };
type Refund = BookingCard & { refund_vnd: number; refund_pct: number; cancel_note: string | null; payer: string | null };
const TABS = ["PENDING", "APPROVED", "NEEDS_REVIEW", "REJECTED"] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const user = await requireRole(["FINANCE", "PRODUCT_OWNER"]);
  const { s } = await searchParams;
  const status = TABS.includes(s as (typeof TABS)[number]) ? (s as string) : "PENDING";
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const [list, events, refundRes] = await Promise.all([
    supabase.rpc("app_finance_bookings", { p_status: status }),
    supabase.rpc("app_bank_credit_events", { p_only_unmatched: true }),
    supabase.rpc("app_refund_queue"),
  ]);
  const rows = (list.data as BookingCard[] | null) ?? [];
  const unmatched = (events.data as CreditEvent[] | null) ?? [];

  const refunds = (refundRes.data as Refund[] | null) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("fin.title")}</h1>
        <p className="text-sm text-slate-600">{t("fin.lead")}</p>
        {!emailEnabled() && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("fin.noEmail")}</p>}
      </div>

      <nav className="flex gap-2 text-sm">
        {TABS.map((x) => (
          <Link key={x} href={`/quan-tri/thanh-toan?s=${x}`} className={`rounded-lg border px-3 py-1.5 ${x === status ? "border-[var(--brand)] bg-white font-semibold text-[var(--brand)]" : "border-slate-200"}`}>{t(`fin.tab.${x}`)}</Link>
        ))}
      </nav>

      {list.error && <p className="text-sm text-red-600">{list.error.message}</p>}
      {rows.length === 0 && !list.error && <p className="card text-sm text-slate-500">{t("fin.empty")}</p>}
      <div className="space-y-3">
        {rows.map((b) => (
          <div key={b.id} className="card grid gap-4 lg:grid-cols-[1fr_380px]">
            <div className="space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold">{b.candidate_code}</span><span className="text-slate-400">{b.booking_code}</span>
                <span className="badge">{t(`reg.hold.${b.hold_status}`)}</span><span className="badge">{t(`reg.pay.${b.payment_status}`)}</span>
                {b.finance_status === "APPROVED" && <span className="badge">{t("fin.email")}: {b.email_status}</span>}
              </div>
              <div className="font-medium">{b.full_name} · {b.phone} · {b.email}</div>
              <div>{formatExamDate(b.exam_date, locale)} {b.start_time} · {b.center_name}</div>
              <div>{t("fin.amount")}: <b>{formatVnd(b.amount_vnd)}</b> · {t("fin.content")}: <span className="rounded bg-yellow-100 px-1 font-mono">{b.transfer_reference}</span></div>
              {b.hold_status === "HELD" && b.hold_expires_at && <div className="text-xs text-slate-500">{t("fin.holdUntil", { at: new Date(b.hold_expires_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) })}</div>}
            </div>
            <div>
              {b.finance_status === "APPROVED" ? <ResendForm bookingId={b.id} /> : <ConfirmForm bookingId={b.id} />}
            </div>
          </div>
        ))}
      </div>

      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">{t("rf.title")}{refunds.length > 0 && <span className="badge ml-2 !bg-red-100 !text-red-800">{refunds.length}</span>}</h2>
          <p className="text-sm text-slate-500">{t("rf.lead")}</p>
        </div>
        {refunds.length === 0 && <p className="text-sm text-slate-500">{t("rf.none")}</p>}
        {refunds.map((r) => (
          <div key={r.id} className="grid gap-3 border-t border-slate-100 pt-3 text-sm lg:grid-cols-[1fr_320px]">
            <div className="space-y-1">
              <p><span className="font-mono font-semibold">{r.candidate_code}</span> · {r.full_name} · {r.phone}</p>
              <p className="font-semibold">{t("rf.amount", { fee: formatVnd(r.refund_vnd), pct: r.refund_pct })}</p>
              {r.payer && <p>{t("rf.payer", { name: r.payer })}</p>}
              <p className="text-xs text-slate-500">{r.cancel_note}</p>
            </div>
            <ActionForm action={refundDoneAction} submit={t("rf.done")} className="space-y-2">
              <input type="hidden" name="booking_id" value={r.id} />
              <input name="bank_ref" required minLength={3} maxLength={100} placeholder={t("rf.ref")} aria-label={t("rf.ref")} className="input" />
            </ActionForm>
          </div>
        ))}
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">{t("fin.unmatched")}</h2>
        <p className="text-sm text-slate-500">{t("fin.unmatchedLead")}</p>
        {unmatched.length === 0 ? <p className="text-sm text-slate-500">{t("fin.none")}</p> : (
          <table className="tbl">
            <thead><tr><th>{t("fin.txn")}</th><th>{t("fin.amount")}</th><th>{t("fin.content")}</th><th>{t("fin.result")}</th></tr></thead>
            <tbody>{unmatched.map((e) => (
              <tr key={e.id}><td className="font-mono text-xs">{e.bank_txn_ref}<br />{e.received_at && new Date(e.received_at).toLocaleString("vi-VN")}</td><td>{formatVnd(e.amount_vnd)}</td><td className="text-xs">{e.content}</td><td>{e.result}{e.booking_code ? ` · ${e.booking_code}` : ""}</td></tr>
            ))}</tbody>
          </table>
        )}
      </section>

      {user.roles.some((r) => r === "PRODUCT_OWNER" || r === "TECH_LEAD") && (
        <section className="card space-y-2 text-sm">
          <h2 className="font-semibold">{t("fin.webhookTitle")}</h2>
          <p className="text-slate-600">{t("fin.webhookLead")}</p>
          <p>URL: <code className="rounded bg-slate-100 px-1">{portalUrl()}/api/thanh-toan/webhook</code></p>
          <WebhookSecret />
        </section>
      )}
    </div>
  );
}
