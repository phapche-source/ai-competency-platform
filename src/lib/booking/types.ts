import { dateLocale } from "@/i18n/config";
/** Shapes returned by the app_14 booking RPCs (aivac_core.booking_card). Safe to import on client and server. */
export type BookingCard = {
  id: string;
  booking_code: string;
  candidate_code: string;
  full_name: string;
  email: string;
  phone: string | null;
  date_of_birth: string | null;
  framework_code: string | null;
  program_code: string;
  locale: string;
  exam_date: string;
  shift_name: string | null;
  start_time: string | null;
  end_time: string | null;
  checkin_time: string | null;
  center_code: string;
  center_name: string;
  center_city: string | null;
  center_address: string | null;
  center_phone: string | null;
  center_email: string | null;
  room_name: string | null;
  hold_status: "HELD" | "CONFIRMED" | "EXPIRED" | "RELEASED";
  hold_expires_at: string | null;
  payment_status: "UNPAID" | "REPORTED" | "PAID" | "REFUNDED";
  finance_status: "PENDING" | "NEEDS_REVIEW" | "APPROVED" | "REJECTED";
  confirmation_status: string;
  email_status: "NOT_SENT" | "PENDING" | "SENT" | "FAILED" | "BLOCKED_NO_RESEND";
  email_sent_at: string | null;
  finance_approved_at: string | null;
  created_at: string;
  amount_vnd: number | null;
  currency: string;
  transfer_reference: string | null;
  beneficiary_name: string | null;
  account_number: string | null;
  bank_name: string | null;
  bank_bin: string | null;
  bank_verified: boolean;
  credit_verified: boolean;
  doc_folder: string | null;
  portrait_ref: string | null;
  cccd_front_ref: string | null;
  cccd_back_ref: string | null;
  has_documents: boolean;
  identity_status: "PENDING" | "MANUAL_VERIFIED" | "MANUAL_REJECTED" | "ESCALATED";
  identity_note: string | null;
  checked_in_at: string | null;
};

export type Slot = {
  id: string;
  code: string;
  program_code: string;
  center_id: string;
  center_code: string;
  center_name: string;
  center_address: string | null;
  exam_date: string;
  shift_name: string | null;
  start_time: string;
  end_time: string;
  checkin_time: string | null;
  remaining: number;
  duration_minutes: number | null;
};

export type Center = { id: string; code: string; name: string; city: string; address: string | null; phone: string | null; email: string | null };

/** Fee shown before a booking exists (the DB fixes 2,800,000 VND per booking). */
export const EXAM_FEE_VND = 2_800_000;

export const formatVnd = (n: number | null | undefined) => (n == null ? "—" : `${n.toLocaleString("vi-VN")} ₫`);

/** dd/mm/yyyy (vi) or e.g. "Mon, 21 Dec 2026" (en), from a YYYY-MM-DD date. */
export function formatExamDate(d: string, locale: string) {
  const [y, m, day] = d.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, day));
  return date.toLocaleDateString(dateLocale(locale), { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
}

/** VietQR image (napas 247) for this booking: amount + transfer content prefilled. */
export function vietQrUrl(b: Pick<BookingCard, "bank_bin" | "account_number" | "amount_vnd" | "transfer_reference" | "beneficiary_name">) {
  if (!b.bank_bin || !b.account_number) return null;
  const q = new URLSearchParams({ amount: String(b.amount_vnd ?? ""), addInfo: b.transfer_reference ?? "", accountName: b.beneficiary_name ?? "" });
  return `https://img.vietqr.io/image/${b.bank_bin}-${b.account_number}-compact2.png?${q}`;
}

export const mapsUrl = (address: string | null, name: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || name)}`;

/** Folder name for a candidate's photos: TS-2026-000014-NGUYEN-VAN-A (no diacritics). */
export function docFolder(candidateCode: string, fullName: string) {
  const slug = fullName.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return slug ? `${candidateCode}-${slug}` : candidateCode;
}
