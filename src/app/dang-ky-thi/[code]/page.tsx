import { dateLocale } from "@/i18n/config";
import { centerText, shiftLabel } from "@/lib/booking/types";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { getT } from "@/i18n/server";
import { myBookings, signedRef } from "@/lib/booking/server";
import { checkinQrText } from "@/lib/email/booking-emails";
import { formatExamDate, formatVnd, mapsUrl, vietQrUrl } from "@/lib/booking/types";
import { ActionForm } from "@/app/quan-tri/action-form";
import { BASE_SECTIONS, Messages } from "@/i18n/sections";
import { applyVoucherAction } from "@/lib/partner/actions";
import { AutoRefresh } from "./auto-refresh";

export async function generateMetadata() {
  return { title: `${(await getT()).t("book.ticket")} · V-THRIVE` };
}

export default async function Page({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ new?: string }> }) {
  const [{ code }, sp, { t, locale }] = await Promise.all([params, searchParams, getT()]);
  const list = await myBookings();
  if (list === "not_ready") return <p className="card text-sm text-amber-800">{t("book.errors.NOT_READY")}</p>;
  const b = list.find((x) => x.booking_code === decodeURIComponent(code));
  if (!b) notFound();

  const confirmed = b.hold_status === "CONFIRMED" && b.finance_status === "APPROVED";
  const waiting = b.hold_status === "HELD";
  const [portrait, qr] = await Promise.all([
    signedRef(b.portrait_ref),
    confirmed ? QRCode.toDataURL(checkinQrText(b), { width: 320, margin: 1 }) : Promise.resolve(null),
  ]);
  const vqr = vietQrUrl(b);
  const holdUntil = b.hold_expires_at ? new Date(b.hold_expires_at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) : "";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/dang-ky-thi" className="text-sm text-[var(--brand)]">← {t("book.title")}</Link>

      {confirmed && (
        <section className="rounded-2xl bg-emerald-600 px-6 py-6 text-white">
          <p className="text-2xl font-bold">🎉 {t("book.congratsTitle")}</p>
          <p className="mt-1 opacity-90">{t("book.congratsText", { email: b.email })}</p>
        </section>
      )}
      {waiting && sp.new && (
        <section className="rounded-2xl bg-blue-50 px-6 py-4 text-blue-900">
          <p className="font-semibold">{t("book.heldTitle")}</p>
          <p className="text-sm">{t("book.heldText", { until: holdUntil })}</p>
        </section>
      )}
      {(b.hold_status === "EXPIRED" || b.hold_status === "RELEASED") && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{t("book.expired")}</p>
      )}

      <section className="card grid gap-6 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1 text-sm">
          <h1 className="mb-2 text-lg font-semibold">{t("book.ticket")}</h1>
          <Row k={t("book.candidateCode")} v={<span className="font-mono text-base font-bold">{b.candidate_code}</span>} />
          <Row k={t("book.bookingCode")} v={<span className="font-mono">{b.booking_code}</span>} />
          <Row k={t("book.fullName")} v={b.full_name} />
          {b.framework_code && <Row k={t("book.framework")} v={`V-THRIVE ${b.framework_code}`} />}
          <Row k={t("book.date")} v={<b>{formatExamDate(b.exam_date, locale)}</b>} />
          <Row k={t("book.time")} v={<b>{b.start_time} – {b.end_time}{` (${shiftLabel(b.start_time, locale)})`}</b>} />
          {b.checkin_time && <Row k={t("book.checkin")} v={b.checkin_time} />}
          <Row k={t("book.place")} v={<>{centerText(b.center_code, b.center_name, b.center_address, locale).name}{b.room_name ? ` · ${b.room_name}` : ""}<br /><span className="text-slate-500">{centerText(b.center_code, b.center_name, b.center_address, locale).address}</span><br />
            <a className="text-[var(--brand)] underline" target="_blank" href={mapsUrl(b.center_address, b.center_name)}>📍 {t("book.map")}</a></>} />
          <Row k={t("book.status")} v={<span className={`badge ${confirmed ? "!bg-emerald-100 !text-emerald-800" : "!bg-amber-100 !text-amber-800"}`}>{confirmed ? t("book.stConfirmed") : waiting ? t("book.stWaitPay") : t("book.stClosed")}</span>} />
          {confirmed && <Row k={t("book.emailStatus")} v={b.email_status === "SENT" ? t("book.emailSent") : t("book.emailPending")} />}
        </div>
        <div className="flex flex-col items-center gap-3">
          {portrait && <img src={portrait} alt="" className="h-36 w-28 rounded-lg object-cover" />}
          {qr && <><img src={qr} alt={b.candidate_code} className="h-36 w-36" /><span className="text-xs text-slate-500">{t("book.qrCheckin")}</span></>}
        </div>
      </section>

      {waiting && !b.transfer_reference && (
        <section className="card space-y-2 text-sm"><h2 className="font-semibold">{t("book.payTitle")}</h2><p>{t("pt.payBySchool")}</p><Row k={t("book.holdUntil")} v={holdUntil} /></section>
      )}
      {waiting && b.transfer_reference && (
        <section className="card space-y-4">
          <h2 className="font-semibold">{t("book.payTitle")}</h2>
          <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
            {vqr ? <img src={vqr} alt="VietQR" className="w-56 rounded-lg border border-slate-200" /> : null}
            <div className="space-y-1 text-sm">
              <Row k={t("book.fee")} v={<b className="text-lg">{formatVnd(b.amount_vnd)}</b>} />
              <Row k={t("book.bank")} v={b.bank_name} />
              <Row k={t("book.account")} v={<span className="font-mono text-base font-semibold">{b.account_number}</span>} />
              <Row k={t("book.beneficiary")} v={b.beneficiary_name} />
              <Row k={t("book.payContent")} v={<span className="rounded bg-yellow-100 px-2 py-0.5 font-mono text-base font-bold">{b.transfer_reference}</span>} />
              <Row k={t("book.holdUntil")} v={holdUntil} />
              <p className="pt-2 text-slate-600">{t("book.payNote")}</p>
            </div>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-[var(--brand)]">{t("pt.vHave")}</summary>
            <Messages sections={[...BASE_SECTIONS, "desk"]}>
              <ActionForm action={applyVoucherAction} ghost submit={t("pt.vApply")} className="mt-2 flex flex-wrap items-center gap-2">
                <input type="hidden" name="booking_id" value={b.id} /><input name="code" required maxLength={30} aria-label={t("pt.vCode")} className="input !w-48" />
              </ActionForm>
            </Messages>
            <p className="mt-1 text-xs text-slate-500">{t("pt.vNotStack")}</p>
          </details>
          <AutoRefresh seconds={20} label={t("book.autoRefresh")} />
        </section>
      )}

      {confirmed && (
        <section className="card space-y-2 text-sm">
          <h2 className="font-semibold">{t("book.bringTitle")}</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t("book.bring1")}</li><li>{t("book.bring2")}</li><li>{t("book.bring3")}</li><li>{t("book.bring4")}</li>
          </ul>
        </section>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid grid-cols-[150px_1fr] gap-2"><span className="text-slate-500">{k}</span><span>{v}</span></div>;
}
