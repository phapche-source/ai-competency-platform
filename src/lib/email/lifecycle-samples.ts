import "server-only";
import type { BookingCard } from "@/lib/booking/types";
import { LIFECYCLE_KINDS, renderLifecycle, type DueEmail, type EmailCopy, type LifecycleKind } from "./lifecycle-emails";
import { sendEmail } from "./resend";

const booking = {
  id: "sample", booking_code: "BK-MAU-0001", candidate_code: "TS-MAU-000001", full_name: "Thí Sinh Mẫu", framework_code: "F2", program_code: "AIU",
  locale: "vi", exam_date: "2027-01-12", start_time: "13:00", end_time: "16:00", checkin_time: "12:30",
  center_code: "HN", center_name: "Trụ sở chính AIVAC — Hà Nội", center_address: "Lô E52, Khu 3HA, đường Đức Diễn, Phường Phú Diễn, TP. Hà Nội",
  hold_expires_at: "2027-01-08T10:00:00Z", amount_vnd: 2_800_000, transfer_reference: "THU MAU KHONG CHUYEN KHOAN",
  beneficiary_name: "CT TNHH AIVAC VIET NAM", account_number: "86863535", bank_name: "ABBANK", bank_bin: "970425", bank_verified: true,
} as BookingCard;

const batch: NonNullable<DueEmail["batch"]> = {
  org_name: "Đối tác Mẫu", batch_code: "BLK-MAU-0001", candidate_count: 45, framework_code: "F2", exam_date: "2027-01-12", start_time: "13:00", end_time: "16:00",
  center_code: "HN", center_name: booking.center_name, center_address: booking.center_address, amount_vnd: 126_000_000, failed_count: 0,
};

/** One email with made-up data, for the preview in the editor. */
export function sample(kind: LifecycleKind, locale: "vi" | "en", saved?: EmailCopy[], to = "mau@example.com") {
  const partner = kind.startsWith("PARTNER_");
  return renderLifecycle({ id: `sample-${kind}`, kind, to, name: partner ? batch.org_name : booking.full_name, locale, booking: partner ? null : { ...booking, email: to }, batch: partner ? batch : null, credential_code: "AIVAC-MAU-0001" }, saved);
}

/** Sends one sample of every scheduled email, with made-up data, to a single staff address. */
export async function sendSamples(to: string, run: string) {
  const out: { kind: string; status: string; id: string | null; error: string | null }[] = [];
  for (const [i, kind] of LIFECYCLE_KINDS.entries()) {
    const m = sample(kind, "vi", undefined, to);
    const r = await sendEmail({ ...m, to, subject: `[Thư thử ${i + 1}/${LIFECYCLE_KINDS.length}] ${m.subject}`, idempotencyKey: `sample-${run}-${kind}` });
    out.push({ kind, ...r });
    await new Promise((res) => setTimeout(res, 250));
  }
  return out;
}
