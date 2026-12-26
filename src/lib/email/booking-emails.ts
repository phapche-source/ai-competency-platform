import { dateLocale } from "@/i18n/config";
import "server-only";
import QRCode from "qrcode";
import { centerText, formatExamDate, formatVnd, mapsUrl, REFUND_POLICY_URL, shiftLabel, vietQrUrl, type BookingCard } from "@/lib/booking/types";
import { esc, sendEmail, type Attachment, type SendResult } from "./resend";

export const BRAND = "#0052CC";
export const portalUrl = () => (process.env.PUBLIC_APP_URL || "https://thi.aivac.com.vn").replace(/\/$/, "");

/** Text printed in the check-in QR code: the staff check-in page reads it. */
export const checkinQrText = (b: Pick<BookingCard, "candidate_code" | "booking_code">) => `VTHRIVE|${b.candidate_code}|${b.booking_code}`;

const L = {
  vi: {
    congratsSubject: (b: BookingCard) => `Chúc mừng! Bạn đã đăng ký thành công kỳ thi V-THRIVE — ${b.candidate_code}`,
    receiptSubject: (b: BookingCard) => `Đã giữ chỗ thi V-THRIVE — hướng dẫn chuyển khoản ${b.transfer_reference ?? ""}`,
    hello: (n: string) => `Chào ${n},`,
    congrats: "Chúc mừng bạn! AIVAC Việt Nam đã nhận được lệ phí thi. Chỗ thi của bạn đã được xác nhận. Dưới đây là lịch thi và địa điểm thi.",
    schedule: "Lịch thi", place: "Địa điểm thi", map: "Xem bản đồ chỉ đường",
    candidateCode: "Mã thí sinh", bookingCode: "Mã đăng ký", framework: "Khung đánh giá", date: "Ngày thi", time: "Giờ thi",
    checkin: "Giờ có mặt làm thủ tục", room: "Phòng thi", amount: "Lệ phí đã nhận", fee: "Lệ phí thi",
    qrTitle: "Mã QR check-in", qrText: "Xuất trình mã này (trên điện thoại hoặc bản in) cho cán bộ tại bàn check-in.",
    bring: "Khi đi thi, bạn nhớ:",
    bringItems: [
      "Mang Căn cước công dân bản gốc (đúng số đã đăng ký).",
      "Có mặt trước giờ thi ít nhất 30 phút để làm thủ tục check-in.",
      "Tại bàn check-in, cán bộ chụp ảnh khuôn mặt của bạn và đối chiếu với ảnh chân dung bạn đã nộp khi đăng ký.",
      "Không mang tài liệu, thiết bị ghi âm hay ghi hình vào phòng thi.",
    ],
    portal: "Xem phiếu dự thi trực tuyến", contact: "Cần hỗ trợ? Liên hệ điểm thi",
    sign: "Trân trọng,\nHội đồng thi V-THRIVE — AIVAC Việt Nam",
    calendar: "Tệp lịch (.ics) đính kèm giúp bạn thêm lịch thi vào điện thoại.",
    receiptLead: "AIVAC Việt Nam đã giữ chỗ thi cho bạn. Vui lòng chuyển khoản lệ phí để hoàn tất đăng ký.",
    payTitle: "Thông tin chuyển khoản", bank: "Ngân hàng", account: "Số tài khoản", beneficiary: "Chủ tài khoản",
    payContent: "Nội dung chuyển khoản (bắt buộc ghi đúng)", holdUntil: "Giữ chỗ đến",
    payNote: "Quét mã VietQR bằng ứng dụng ngân hàng để điền sẵn số tiền và nội dung. Ngay khi tiền về tài khoản, hệ thống tự xác nhận và gửi thư chúc mừng kèm lịch thi, địa điểm và mã QR check-in.",
  },
  en: {
    congratsSubject: (b: BookingCard) => `Congratulations! Your V-THRIVE exam registration is confirmed — ${b.candidate_code}`,
    receiptSubject: (b: BookingCard) => `V-THRIVE seat reserved — payment instructions ${b.transfer_reference ?? ""}`,
    hello: (n: string) => `Dear ${n},`,
    congrats: "Congratulations! AIVAC Vietnam has received your exam fee and your seat is confirmed. Your exam schedule and venue are below.",
    schedule: "Exam schedule", place: "Exam venue", map: "Open map and directions",
    candidateCode: "Candidate code", bookingCode: "Registration code", framework: "Framework", date: "Exam date", time: "Exam time",
    checkin: "Arrive for check-in by", room: "Room", amount: "Fee received", fee: "Exam fee",
    qrTitle: "Check-in QR code", qrText: "Show this code (on your phone or printed) at the check-in desk.",
    bring: "On exam day, please:",
    bringItems: [
      "Bring your original citizen ID card (the one you registered).",
      "Arrive at least 30 minutes before the exam for check-in.",
      "At check-in, staff take a photo of your face and compare it with the portrait you submitted.",
      "Do not bring notes, recording or camera devices into the exam room.",
    ],
    portal: "View your admission ticket online", contact: "Need help? Contact the venue",
    sign: "Best regards,\nV-THRIVE Exam Board — AIVAC Vietnam",
    calendar: "The attached calendar file (.ics) adds the exam to your phone's calendar.",
    receiptLead: "AIVAC Vietnam has reserved an exam seat for you. Please transfer the exam fee to complete your registration.",
    payTitle: "Bank transfer details", bank: "Bank", account: "Account number", beneficiary: "Account holder",
    payContent: "Transfer description (must match exactly)", holdUntil: "Seat held until",
    payNote: "Scan the VietQR code in your banking app to prefill the amount and description. As soon as the money arrives, the system confirms automatically and emails your exam schedule, venue and check-in QR code.",
  },
} as const;

const lang = (b: BookingCard) => (b.locale === "vi" ? L.vi : L.en);
export const timeRange = (b: BookingCard) => [b.start_time, b.end_time].filter(Boolean).join(" – ") + (b.start_time ? ` (${shiftLabel(b.start_time, b.locale)})` : "");

/** Venue name/address in the email's language (DB holds Vietnamese only). */
export function localize(b: BookingCard): BookingCard {
  const c = centerText(b.center_code, b.center_name, b.center_address, b.locale);
  return { ...b, center_name: c.name, center_address: c.address };
}

export function row(label: string, value: string, strong = false) {
  return `<tr><td style="padding:6px 12px 6px 0;color:#64748b;white-space:nowrap;vertical-align:top">${esc(label)}</td><td style="padding:6px 0;${strong ? "font-weight:700;color:#0f172a" : "color:#0f172a"}">${value}</td></tr>`;
}

export function shell(inner: string) {
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#0f172a">
<div style="max-width:600px;margin:0 auto;padding:24px 12px">
<div style="background:${BRAND};color:#fff;border-radius:12px 12px 0 0;padding:20px 24px"><img src="${esc(portalUrl())}/site/logo-mark-white.png" alt="AIVAC" height="26" style="display:block;height:26px;width:auto"><div style="font-size:12px;margin-top:6px;opacity:.9">AI Skill. Global Standards</div></div>
<div style="background:#fff;border-radius:0 0 12px 12px;padding:24px">${inner}</div>
<p style="text-align:center;font-size:12px;color:#94a3b8;margin-top:16px">Công ty TNHH AIVAC Việt Nam · 0786 751 313 · ${esc(portalUrl().replace(/^https?:\/\//, ""))}</p>
</div></body></html>`;
}

const icsDate = (d: string, t: string | null) => `${d.replaceAll("-", "")}T${(t ?? "08:00").replace(":", "")}00`;

function ics(b: BookingCard) {
  const l = lang(b);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AIVAC//V-THRIVE//VI", "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE", "TZID:Asia/Ho_Chi_Minh", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0700", "TZOFFSETTO:+0700", "END:STANDARD", "END:VTIMEZONE",
    "BEGIN:VEVENT", `UID:${b.booking_code}@aivac.vn`, `SEQUENCE:${Math.floor(Date.now() / 60000) - 29000000}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;TZID=Asia/Ho_Chi_Minh:${icsDate(b.exam_date, b.checkin_time ?? b.start_time)}`,
    `DTEND;TZID=Asia/Ho_Chi_Minh:${icsDate(b.exam_date, b.end_time)}`,
    `SUMMARY:V-THRIVE ${b.framework_code ?? ""} — ${b.candidate_code}`,
    `LOCATION:${`${b.center_name}, ${b.center_address ?? ""}`.replace(/[,;]/g, (m) => `\\${m}`)}`,
    `DESCRIPTION:${l.candidateCode}: ${b.candidate_code}\\n${l.checkin}: ${b.checkin_time ?? ""}`,
    "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:V-THRIVE", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return Buffer.from(lines.join("\r\n"), "utf8");
}

/** "Chúc mừng" email after the fee is confirmed: schedule, venue, map, check-in QR and calendar file. */
export async function sendBookingConfirmed(raw: BookingCard): Promise<SendResult> {
  const b = localize(raw);
  const l = lang(b);
  const qr = await QRCode.toBuffer(checkinQrText(b), { width: 360, margin: 1, errorCorrectionLevel: "M" });
  const ticket = `${portalUrl()}/dang-ky-thi/${encodeURIComponent(b.booking_code)}`;
  const map = mapsUrl(b.center_address, b.center_name);
  const html = shell(`
<h1 style="margin:0 0 4px;font-size:22px;color:${BRAND}">🎉 ${esc(l.congratsSubject(b).split("!")[0])}!</h1>
<p>${esc(l.hello(b.full_name))}</p><p>${esc(l.congrats)}</p>
<h2 style="font-size:16px;margin:20px 0 6px">${esc(l.schedule)}</h2>
<table style="border-collapse:collapse">
${row(l.candidateCode, esc(b.candidate_code), true)}${row(l.bookingCode, esc(b.booking_code))}
${b.framework_code ? row(l.framework, esc(`V-THRIVE ${b.framework_code}`)) : ""}
${row(l.date, esc(formatExamDate(b.exam_date, b.locale)), true)}${row(l.time, esc(timeRange(b)), true)}
${b.checkin_time ? row(l.checkin, esc(b.checkin_time)) : ""}${b.room_name ? row(l.room, esc(b.room_name)) : ""}
${row(l.amount, esc(formatVnd(b.amount_vnd)))}
</table>
<h2 style="font-size:16px;margin:20px 0 6px">${esc(l.place)}</h2>
<p style="margin:0"><b>${esc(b.center_name)}</b><br>${esc(b.center_address ?? "")}${b.center_phone ? `<br>☎ ${esc(b.center_phone)}` : ""}</p>
<p><a href="${esc(map)}" style="color:${BRAND}">📍 ${esc(l.map)}</a></p>
<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;text-align:center;margin:20px 0">
<div style="font-weight:700">${esc(l.qrTitle)}</div>
<img src="cid:checkin-qr" alt="${esc(b.candidate_code)}" width="180" height="180" style="margin:8px auto;display:block">
<div style="font-family:monospace;font-size:16px">${esc(b.candidate_code)}</div>
<div style="font-size:13px;color:#64748b">${esc(l.qrText)}</div></div>
<p style="margin-bottom:4px"><b>${esc(l.bring)}</b></p>
<ul style="margin-top:0;padding-left:20px">${l.bringItems.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>
<p><a href="${esc(ticket)}" style="display:inline-block;background:${BRAND};color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px">${esc(l.portal)}</a></p>
<p style="font-size:13px;color:#64748b">${esc(l.calendar)}</p>
${b.center_phone || b.center_email ? `<p style="font-size:13px;color:#64748b">${esc(l.contact)}: ${esc([b.center_phone, b.center_email].filter(Boolean).join(" · "))}</p>` : ""}
<p style="white-space:pre-line">${esc(l.sign)}</p>`);
  const text = [
    l.hello(b.full_name), "", l.congrats, "",
    `${l.candidateCode}: ${b.candidate_code}`, `${l.bookingCode}: ${b.booking_code}`,
    `${l.date}: ${formatExamDate(b.exam_date, b.locale)}`, `${l.time}: ${timeRange(b)}`,
    b.checkin_time ? `${l.checkin}: ${b.checkin_time}` : "",
    `${l.place}: ${b.center_name}, ${b.center_address ?? ""}`, `${l.map}: ${map}`, "",
    l.bring, ...l.bringItems.map((i) => `- ${i}`), "", `${l.portal}: ${ticket}`, "", l.sign,
  ].filter((x) => x !== null).join("\n");
  const attachments: Attachment[] = [
    { filename: "checkin-qr.png", content: qr, contentType: "image/png", contentId: "checkin-qr" },
    { filename: `lich-thi-${b.candidate_code}.ics`, content: ics(b), contentType: "text/calendar" },
  ];
  return sendEmail({ to: b.email, subject: l.congratsSubject(b), html, text, attachments, idempotencyKey: `confirmed-${b.id}` });
}

/** Right after booking: seat held, how to pay (VietQR). */
export async function sendBookingReceipt(raw: BookingCard): Promise<SendResult> {
  const b = localize(raw);
  const l = lang(b);
  const qr = vietQrUrl(b);
  const ticket = `${portalUrl()}/dang-ky-thi/${encodeURIComponent(b.booking_code)}`;
  const hold = b.hold_expires_at ? new Date(b.hold_expires_at).toLocaleString(dateLocale(b.locale), { timeZone: "Asia/Ho_Chi_Minh" }) : "";
  const html = shell(`
<p>${esc(l.hello(b.full_name))}</p><p>${esc(l.receiptLead)}</p>
<table style="border-collapse:collapse">
${row(l.candidateCode, esc(b.candidate_code), true)}${row(l.date, esc(formatExamDate(b.exam_date, b.locale)))}${row(l.time, esc(timeRange(b)))}
${row(l.place, esc(`${b.center_name}, ${b.center_address ?? ""}`))}${hold ? row(l.holdUntil, esc(hold), true) : ""}
</table>
<h2 style="font-size:16px;margin:20px 0 6px">${esc(l.payTitle)}</h2>
<table style="border-collapse:collapse">
${row(l.fee, esc(formatVnd(b.amount_vnd)), true)}
${row(l.bank, esc(b.bank_name ?? ""))}${row(l.account, esc(b.account_number ?? ""), true)}${row(l.beneficiary, esc(b.beneficiary_name ?? ""))}
${row(l.payContent, `<span style="font-family:monospace;font-size:16px;font-weight:700">${esc(b.transfer_reference ?? "")}</span>`)}
</table>
${qr ? `<p style="text-align:center"><img src="${esc(qr)}" alt="VietQR" width="260" style="max-width:100%"></p>` : ""}
<p style="font-size:13px;color:#64748b">${esc(l.payNote)}</p>
<p><a href="${esc(ticket)}" style="display:inline-block;background:${BRAND};color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px">${esc(l.portal)}</a></p>
<p style="white-space:pre-line">${esc(l.sign)}</p>`);
  const text = [
    l.hello(b.full_name), "", l.receiptLead, "",
    `${l.candidateCode}: ${b.candidate_code}`, `${l.date}: ${formatExamDate(b.exam_date, b.locale)} ${timeRange(b)}`,
    `${l.place}: ${b.center_name}, ${b.center_address ?? ""}`, hold ? `${l.holdUntil}: ${hold}` : "", "",
    `${l.payTitle}: ${formatVnd(b.amount_vnd)} · ${b.bank_name} · ${b.account_number} · ${b.beneficiary_name}`,
    `${l.payContent}: ${b.transfer_reference}`, "", l.payNote, "", `${l.portal}: ${ticket}`, "", l.sign,
  ].join("\n");
  return sendEmail({ to: b.email, subject: l.receiptSubject(b), html, text, idempotencyKey: `receipt-${b.id}` });
}

const CHANGE = {
  vi: {
    movedSubject: (c: string) => `Lịch thi V-THRIVE của bạn đã đổi — ${c}`,
    movedLead: "Lịch thi của bạn đã được đổi. Vui lòng dùng lịch và địa điểm mới dưới đây. Mã QR check-in vẫn là mã này.",
    old: "Lịch cũ (không còn dùng)", new: "Lịch thi mới", fee: "Phí đổi lịch",
    cancelSubject: (c: string) => `Đã hủy đăng ký thi V-THRIVE — ${c}`,
    cancelLead: "Đăng ký thi dưới đây đã được hủy.",
    refund: (a: string) => `AIVAC sẽ hoàn ${a} về tài khoản đã chuyển lệ phí, theo chính sách hủy, đổi, hoàn tiền.`,
    noRefund: "Theo chính sách hủy, đổi, hoàn tiền, đăng ký này không được hoàn lệ phí.",
    policy: "Xem chính sách", ask: "Nếu bạn không yêu cầu việc này, hãy trả lời thư này hoặc gọi 0786 751 313.",
  },
  en: {
    movedSubject: (c: string) => `Your V-THRIVE exam schedule has changed — ${c}`,
    movedLead: "Your exam has been moved. Please use the new schedule and venue below. Your check-in QR code stays the same.",
    old: "Previous schedule (no longer valid)", new: "New exam schedule", fee: "Change fee",
    cancelSubject: (c: string) => `Your V-THRIVE registration was cancelled — ${c}`,
    cancelLead: "The exam registration below has been cancelled.",
    refund: (a: string) => `AIVAC will refund ${a} to the account that paid the fee, under the cancellation and refund policy.`,
    noRefund: "Under the cancellation and refund policy, this registration is not refundable.",
    policy: "Read the policy", ask: "If you did not ask for this, please reply to this email or call +84 786 751 313.",
  },
} as const;

/** The exam was moved to another session: new schedule, same check-in QR, new calendar file. */
export async function sendBookingMoved(raw: BookingCard, change: { old_date: string; old_time: string | null; fee_vnd: number }): Promise<SendResult> {
  const b = localize(raw);
  const l = lang(b);
  const c = b.locale === "vi" ? CHANGE.vi : CHANGE.en;
  const confirmed = b.hold_status === "CONFIRMED";
  const ticket = `${portalUrl()}/dang-ky-thi/${encodeURIComponent(b.booking_code)}`;
  const map = mapsUrl(b.center_address, b.center_name);
  const before = `${formatExamDate(change.old_date, b.locale)}${change.old_time ? ` · ${change.old_time}` : ""}`;
  const html = shell(`
<p>${esc(l.hello(b.full_name))}</p><p>${esc(c.movedLead)}</p>
<h2 style="font-size:16px;margin:20px 0 6px">${esc(c.new)}</h2>
<table style="border-collapse:collapse">
${row(l.candidateCode, esc(b.candidate_code), true)}${row(l.date, esc(formatExamDate(b.exam_date, b.locale)), true)}${row(l.time, esc(timeRange(b)), true)}
${b.checkin_time ? row(l.checkin, esc(b.checkin_time)) : ""}${b.room_name ? row(l.room, esc(b.room_name)) : ""}
${row(l.place, `<b>${esc(b.center_name)}</b><br>${esc(b.center_address ?? "")}<br><a href="${esc(map)}" style="color:${BRAND}">${esc(l.map)}</a>`)}
${row(c.old, `<s>${esc(before)}</s>`)}${change.fee_vnd > 0 ? row(c.fee, esc(formatVnd(change.fee_vnd))) : ""}
</table>
${confirmed ? `<p style="text-align:center"><img src="cid:checkin-qr" alt="${esc(b.candidate_code)}" width="180" height="180"></p>` : ""}
<p><a href="${esc(ticket)}" style="display:inline-block;background:${BRAND};color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px">${esc(l.portal)}</a></p>
<p style="font-size:13px;color:#64748b">${esc(c.ask)}</p>
<p style="white-space:pre-line">${esc(l.sign)}</p>`);
  const text = [
    l.hello(b.full_name), "", c.movedLead, "", `${l.candidateCode}: ${b.candidate_code}`,
    `${l.date}: ${formatExamDate(b.exam_date, b.locale)}`, `${l.time}: ${timeRange(b)}`, `${l.place}: ${b.center_name}, ${b.center_address ?? ""}`,
    `${c.old}: ${before}`, change.fee_vnd > 0 ? `${c.fee}: ${formatVnd(change.fee_vnd)}` : "", "", `${l.portal}: ${ticket}`, "", c.ask, "", l.sign,
  ].join("\n");
  const attachments: Attachment[] = [{ filename: `lich-thi-${b.candidate_code}.ics`, content: ics(b), contentType: "text/calendar" }];
  if (confirmed) attachments.push({ filename: "checkin-qr.png", content: await QRCode.toBuffer(checkinQrText(b), { width: 360, margin: 1, errorCorrectionLevel: "M" }), contentType: "image/png", contentId: "checkin-qr" });
  return sendEmail({ to: b.email, subject: c.movedSubject(b.candidate_code), html, text, attachments, idempotencyKey: `moved-${b.id}-${change.old_date}-${change.old_time}-${b.exam_date}-${b.start_time}-${b.center_code}` });
}

/** The registration was cancelled by staff, with the refund that follows from the policy. */
export async function sendBookingCancelled(raw: BookingCard, refund: { paid: boolean; refund_vnd: number }): Promise<SendResult> {
  const b = localize(raw);
  const l = lang(b);
  const c = b.locale === "vi" ? CHANGE.vi : CHANGE.en;
  const money = !refund.paid ? "" : refund.refund_vnd > 0 ? c.refund(formatVnd(refund.refund_vnd)) : c.noRefund;
  const html = shell(`
<p>${esc(l.hello(b.full_name))}</p><p>${esc(c.cancelLead)}</p>
<table style="border-collapse:collapse">
${row(l.candidateCode, esc(b.candidate_code), true)}${row(l.bookingCode, esc(b.booking_code))}
${row(l.date, esc(formatExamDate(b.exam_date, b.locale)))}${row(l.time, esc(timeRange(b)))}${row(l.place, esc(b.center_name))}
</table>
${money ? `<p>${esc(money)} <a href="${esc(REFUND_POLICY_URL)}" style="color:${BRAND}">${esc(c.policy)}</a></p>` : ""}
<p style="font-size:13px;color:#64748b">${esc(c.ask)}</p>
<p style="white-space:pre-line">${esc(l.sign)}</p>`);
  const text = [
    l.hello(b.full_name), "", c.cancelLead, "", `${l.candidateCode}: ${b.candidate_code}`, `${l.bookingCode}: ${b.booking_code}`,
    `${l.date}: ${formatExamDate(b.exam_date, b.locale)} ${timeRange(b)}`, "", money ? `${money} ${REFUND_POLICY_URL}` : "", "", c.ask, "", l.sign,
  ].join("\n");
  return sendEmail({ to: b.email, subject: c.cancelSubject(b.candidate_code), html, text, idempotencyKey: `cancelled-${b.id}` });
}
