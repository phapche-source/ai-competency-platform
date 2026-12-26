import "server-only";
import { formatExamDate, formatVnd, mapsUrl, type BookingCard } from "@/lib/booking/types";
import { BRAND, localize, portalUrl, row, shell, timeRange } from "./booking-emails";
import { esc, sendEmail, type SendResult } from "./resend";

/**
 * Emails sent by the scheduler at each step after registration. The database decides who is due
 * (app_email_due) and guarantees each email goes out once; this file only holds the wording.
 * Results never appear in an email, only a link to sign in.
 */
export const LIFECYCLE_KINDS = [
  "PAYMENT_REMINDER", "HOLD_EXPIRED", "EXAM_REMINDER_3D", "EXAM_REMINDER_1D",
  "THEORY_RESULT", "RESULT_AVAILABLE", "CREDENTIAL_ISSUED",
  "PARTNER_BATCH_RECEIVED", "PARTNER_PAYMENT_CONFIRMED", "PARTNER_EXAM_REMINDER_3D", "PARTNER_RESULTS_READY",
] as const;
export type LifecycleKind = (typeof LIFECYCLE_KINDS)[number];

export type PartnerBatch = {
  org_name: string; batch_code: string; candidate_count: number; framework_code: string | null;
  exam_date: string; start_time: string | null; end_time: string | null; center_name: string; center_address: string | null;
  center_code: string | null; amount_vnd: number | null; failed_count?: number;
};
export type DueEmail = {
  id: string; kind: LifecycleKind; to: string; name: string; locale: "vi" | "en";
  booking: BookingCard | null; batch: PartnerBatch | null; credential_code?: string | null;
  /** Result of a trial exam (thi thử): no certificate follows. */
  trial?: boolean;
};
export type Rendered = { subject: string; html: string; text: string };

type Copy = { subject: string; lead: string; notes?: string[]; button: string; path: string; closing?: string };

const copyFor = (m: DueEmail): Copy => {
  const vi = m.locale === "vi";
  const code = m.booking?.candidate_code ?? "";
  // Trial candidates may have no booking, and then no candidate code to show in the subject.
  const tag = code ? (vi ? `, mã ${code}` : `, ${code}`) : "";
  const trialNote = m.trial ? [vi ? "Đây là bài thi thử, kết quả không dùng để cấp chứng chỉ." : "This was a trial exam; the result is not used to issue a certificate."] : undefined;
  const batch = m.batch?.batch_code ?? "";
  const ticket = m.booking ? `/dang-ky-thi/${encodeURIComponent(m.booking.booking_code)}` : "/";
  const bring = vi
    ? ["Mang Căn cước công dân bản gốc, đúng số đã đăng ký.", "Có mặt trước giờ thi ít nhất 30 phút để làm thủ tục check-in.", "Mở sẵn mã QR check-in trong phiếu dự thi trên điện thoại, hoặc in ra giấy.", "Không mang tài liệu, thiết bị ghi âm hay ghi hình vào phòng thi."]
    : ["Bring your original citizen ID card, the one you registered.", "Arrive at least 30 minutes early for check-in.", "Have the check-in QR code from your admission ticket ready on your phone or on paper.", "Do not bring notes, recording or camera devices into the exam room."];
  switch (m.kind) {
    case "PAYMENT_REMINDER":
      return vi
        ? { subject: `Nhắc chuyển khoản lệ phí thi, mã ${code}`, lead: "Chỗ thi của bạn đang được giữ nhưng AIVAC chưa nhận được lệ phí. Vui lòng chuyển khoản trước thời hạn dưới đây để không mất chỗ.", notes: ["Ghi đúng nội dung chuyển khoản để hệ thống tự xác nhận.", "Nếu bạn vừa chuyển khoản, vui lòng bỏ qua thư này."], button: "Xem mã VietQR để chuyển khoản", path: ticket }
        : { subject: `Payment reminder for your exam, ${code}`, lead: "Your seat is reserved, but AIVAC has not received the exam fee yet. Please transfer it before the deadline below to keep your seat.", notes: ["Use the exact transfer description so the system can confirm automatically.", "If you have just paid, please ignore this email."], button: "Open the VietQR payment code", path: ticket };
    case "HOLD_EXPIRED":
      return vi
        ? { subject: `Đã hết hạn giữ chỗ thi, mã ${code}`, lead: "Thời gian giữ chỗ đã hết và AIVAC chưa nhận được lệ phí, nên chỗ thi này đã được mở lại cho thí sinh khác. Bạn có thể chọn lịch thi mới bất cứ lúc nào.", notes: ["Nếu bạn đã chuyển khoản, vui lòng trả lời thư này kèm ảnh biên lai để được hỗ trợ."], button: "Chọn lịch thi mới", path: "/dang-ky-thi" }
        : { subject: `Your seat reservation has expired, ${code}`, lead: "The reservation period ended before AIVAC received the exam fee, so this seat is open to other candidates again. You can choose a new session at any time.", notes: ["If you have already paid, please reply to this email with your receipt."], button: "Choose a new session", path: "/dang-ky-thi" };
    case "EXAM_REMINDER_3D":
      return vi
        ? { subject: `Còn 3 ngày đến ngày thi, mã ${code}`, lead: "Kỳ thi V-THRIVE của bạn còn 3 ngày nữa. Vui lòng kiểm tra lại lịch thi, địa điểm và giấy tờ cần mang.", notes: bring, button: "Mở phiếu dự thi", path: ticket }
        : { subject: `Your exam is in 3 days, ${code}`, lead: "Your V-THRIVE exam is in 3 days. Please check your schedule, venue and the documents to bring.", notes: bring, button: "Open your admission ticket", path: ticket };
    case "EXAM_REMINDER_1D":
      return vi
        ? { subject: `Ngày mai bạn thi, mã ${code}`, lead: "Ngày mai là ngày thi V-THRIVE của bạn. AIVAC chúc bạn thi tốt!", notes: bring, button: "Mở phiếu dự thi", path: ticket }
        : { subject: `Your exam is tomorrow, ${code}`, lead: "Your V-THRIVE exam is tomorrow. AIVAC wishes you every success!", notes: bring, button: "Open your admission ticket", path: ticket };
    case "THEORY_RESULT":
      return vi
        ? { subject: `${m.trial ? "Đã có kết quả thi thử lý thuyết" : "Đã có kết quả phần lý thuyết"}${tag}`, lead: `${m.trial ? "Bài thi thử lý thuyết" : "Phần thi lý thuyết"} của bạn đã được chấm. Đăng nhập để xem kết quả và cấp độ bạn được dự thi thực hành.`, notes: trialNote, button: "Xem kết quả lý thuyết", path: "/ket-qua" }
        : { subject: `Your ${m.trial ? "trial " : ""}theory result is ready${tag}`, lead: `Your ${m.trial ? "trial theory exam" : "theory exam"} has been scored. Sign in to see your result and the practical level you may attempt.`, notes: trialNote, button: "View theory result", path: "/ket-qua" };
    case "RESULT_AVAILABLE":
      return vi
        ? { subject: `${m.trial ? "Đã có kết quả thi thử V-THRIVE" : "Đã có kết quả kỳ thi V-THRIVE"}${tag}`, lead: "Hội đồng thi đã phê duyệt kết quả của bạn. Để bảo vệ thông tin cá nhân, kết quả chỉ hiển thị sau khi đăng nhập.", notes: trialNote, button: "Đăng nhập xem kết quả", path: "/ket-qua" }
        : { subject: `Your V-THRIVE ${m.trial ? "trial " : ""}result is available${tag}`, lead: "The Exam Board has approved your result. To protect your privacy it is shown only after you sign in.", notes: trialNote, button: "Sign in to view your result", path: "/ket-qua" };
    case "CREDENTIAL_ISSUED": {
      const verify = `/xac-minh/${encodeURIComponent(m.credential_code ?? "")}`;
      return vi
        ? { subject: `Chúc mừng! Chứng chỉ của bạn đã được cấp, số ${m.credential_code ?? ""}`, lead: "Chúc mừng bạn đã được cấp chứng chỉ năng lực AI! Chứng chỉ có mã QR để nhà trường và nhà tuyển dụng kiểm tra trực tuyến.", notes: ["Tải bản PDF tại mục Chứng chỉ sau khi đăng nhập.", `Đường dẫn xác minh: ${portalUrl()}${verify}`], button: "Xem chứng chỉ của tôi", path: "/chung-chi" }
        : { subject: `Congratulations! Your certificate has been issued, no. ${m.credential_code ?? ""}`, lead: "Congratulations on earning your AI competency certificate! It carries a QR code that schools and employers can verify online.", notes: ["Sign in and open Certificates to download the PDF.", `Verification link: ${portalUrl()}${verify}`], button: "View my certificate", path: "/chung-chi" };
    }
    case "PARTNER_BATCH_RECEIVED":
      return vi
        ? { subject: `Đã nhận danh sách đăng ký thi ${batch}`, lead: "AIVAC Việt Nam đã nhận danh sách thí sinh do Quý đơn vị đăng ký. Thông tin đợt đăng ký như sau.", notes: ["AIVAC sẽ gửi thông tin thanh toán chính thức cho Quý đơn vị trong thư riêng.", "Vui lòng nhắc thí sinh dưới 18 tuổi chuẩn bị giấy đồng ý của phụ huynh."], button: "Liên hệ AIVAC", path: "mailto" }
        : { subject: `Candidate list received, ${batch}`, lead: "AIVAC Vietnam has received the candidate list registered by your organisation. The details are below.", notes: ["AIVAC will send official payment details in a separate email.", "Please remind candidates under 18 to prepare a parent's consent."], button: "Contact AIVAC", path: "mailto" };
    case "PARTNER_PAYMENT_CONFIRMED":
      return vi
        ? { subject: `Đã xác nhận thanh toán đợt ${batch}`, lead: "AIVAC Việt Nam đã nhận đủ lệ phí của đợt đăng ký này. Toàn bộ chỗ thi đã được xác nhận và từng thí sinh sẽ nhận thư báo lịch thi riêng.", button: "Liên hệ AIVAC", path: "mailto" }
        : { subject: `Payment confirmed for ${batch}`, lead: "AIVAC Vietnam has received the full fee for this registration. All seats are confirmed and each candidate will receive an individual schedule email.", button: "Contact AIVAC", path: "mailto" };
    case "PARTNER_EXAM_REMINDER_3D":
      return vi
        ? { subject: `Còn 3 ngày đến ngày thi của đợt ${batch}`, lead: "Còn 3 ngày nữa là đến ngày thi của thí sinh do Quý đơn vị đăng ký. Kính nhờ Quý đơn vị nhắc thí sinh các việc sau.", notes: bring, button: "Liên hệ AIVAC", path: "mailto" }
        : { subject: `Exam in 3 days for ${batch}`, lead: "Candidates registered by your organisation sit their exam in 3 days. Please remind them of the following.", notes: bring, button: "Contact AIVAC", path: "mailto" };
    case "PARTNER_RESULTS_READY":
      return vi
        ? { subject: `Đợt ${batch} đã có đủ kết quả`, lead: "Hội đồng thi đã phê duyệt kết quả của tất cả thí sinh đã dự thi trong đợt này. Từng thí sinh đã được báo để đăng nhập xem kết quả của mình.", notes: ["Quý đơn vị cần bảng tổng hợp, vui lòng trả lời thư này. AIVAC chỉ cung cấp kết quả cá nhân khi thí sinh hoặc phụ huynh đồng ý."], button: "Liên hệ AIVAC", path: "mailto" }
        : { subject: `Results are complete for ${batch}`, lead: "The Exam Board has approved the results of every candidate in this registration who sat the exam. Each candidate has been told to sign in and view their own result.", notes: ["For a summary report, please reply to this email. AIVAC shares individual results only with the candidate's or parent's consent."], button: "Contact AIVAC", path: "mailto" };
  }
};

const SHOWS_SCHEDULE: LifecycleKind[] = ["PAYMENT_REMINDER", "EXAM_REMINDER_3D", "EXAM_REMINDER_1D", "PARTNER_BATCH_RECEIVED", "PARTNER_PAYMENT_CONFIRMED", "PARTNER_EXAM_REMINDER_3D"];

function details(m: DueEmail): [string, string, boolean][] {
  const vi = m.locale === "vi";
  const T = (a: string, b: string) => (vi ? a : b);
  const out: [string, string, boolean][] = [];
  if (m.batch) {
    const b = m.batch;
    out.push([T("Mã đợt", "Registration batch"), b.batch_code, true], [T("Số thí sinh", "Candidates"), String(b.candidate_count), true]);
    if (b.failed_count && m.kind === "PARTNER_BATCH_RECEIVED") out.push([T("Dòng chưa hợp lệ", "Rows to correct"), String(b.failed_count), false]);
    if (b.framework_code) out.push([T("Khung đánh giá", "Framework"), b.framework_code, false]);
    if (SHOWS_SCHEDULE.includes(m.kind)) {
      out.push([T("Ngày thi", "Exam date"), formatExamDate(b.exam_date, m.locale), true]);
      if (b.start_time) out.push([T("Giờ thi", "Time"), [b.start_time, b.end_time].filter(Boolean).join(" – "), true]);
      out.push([T("Địa điểm", "Venue"), [b.center_name, b.center_address].filter(Boolean).join(", "), false]);
    }
    if (b.amount_vnd && (m.kind === "PARTNER_BATCH_RECEIVED" || m.kind === "PARTNER_PAYMENT_CONFIRMED")) out.push([T("Tổng lệ phí", "Total fee"), formatVnd(b.amount_vnd), true]);
    return out;
  }
  if (!m.booking) return out;
  const b = localize({ ...m.booking, locale: m.locale });
  out.push([T("Mã thí sinh", "Candidate code"), b.candidate_code, true]);
  if (SHOWS_SCHEDULE.includes(m.kind)) {
    out.push([T("Ngày thi", "Exam date"), formatExamDate(b.exam_date, m.locale), true], [T("Giờ thi", "Time"), timeRange(b), true]);
    if (b.checkin_time) out.push([T("Giờ check-in", "Check-in from"), b.checkin_time, false]);
    out.push([T("Địa điểm", "Venue"), [b.center_name, b.center_address].filter(Boolean).join(", "), false]);
  }
  if (m.kind === "PAYMENT_REMINDER") {
    out.push([T("Lệ phí", "Fee"), formatVnd(b.amount_vnd), true]);
    if (b.bank_verified) out.push([T("Tài khoản", "Account"), [b.account_number, b.bank_name, b.beneficiary_name].filter(Boolean).join(" · "), false]);
    out.push([T("Nội dung chuyển khoản", "Transfer description"), b.transfer_reference ?? "", true]);
    if (b.hold_expires_at) out.push([T("Giữ chỗ đến", "Seat held until"), new Date(b.hold_expires_at).toLocaleString(vi ? "vi-VN" : "en-GB", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }), true]);
  }
  return out;
}

/** Wording that staff saved (Hệ thống > Lời thư). Empty fields keep the wording in this file. */
export type EmailCopy = { kind: string; locale: string; subject: string | null; lead: string | null; notes: string[] | null; button: string | null };

function withSaved(m: DueEmail, c: Copy, saved?: EmailCopy[]): Copy {
  const s = saved?.find((x) => x.kind === m.kind && x.locale === m.locale);
  if (!s) return c;
  const values: Record<string, string> = { name: m.batch?.org_name ?? m.name, code: m.booking?.candidate_code ?? "", batch: m.batch?.batch_code ?? "", credential: m.credential_code ?? "" };
  const fill = (x: string) => x.replace(/\{(name|code|batch|credential)\}/g, (_, k: string) => values[k]);
  return { ...c, subject: s.subject ? fill(s.subject).replace(/[\r\n]+/g, " ") : c.subject, lead: s.lead ? fill(s.lead) : c.lead, notes: s.notes?.map(fill) ?? c.notes, button: s.button ? fill(s.button) : c.button };
}

/** The wording in this file, with placeholders, as the starting text of the editor. */
export const builtInCopy = (kind: LifecycleKind, locale: "vi" | "en") => {
  const c = copyFor({ id: "", kind, to: "", name: "{name}", locale, booking: { candidate_code: "{code}", booking_code: "" } as BookingCard, batch: { batch_code: "{batch}", org_name: "{name}" } as PartnerBatch, credential_code: "{credential}" });
  return { subject: c.subject, lead: c.lead, notes: c.notes?.filter((n) => !n.includes("/xac-minh/")) ?? [], button: c.button };
};

export function renderLifecycle(m: DueEmail, saved?: EmailCopy[]): Rendered {
  const vi = m.locale === "vi";
  const c = withSaved(m, copyFor(m), saved);
  const d = details(m);
  const partner = m.kind.startsWith("PARTNER_");
  const hello = partner ? (vi ? `Kính gửi ${m.batch?.org_name ?? m.name},` : `Dear ${m.batch?.org_name ?? m.name},`) : vi ? `Chào ${m.name},` : `Dear ${m.name},`;
  const sign = vi ? "Trân trọng,\nHội đồng thi V-THRIVE, AIVAC Việt Nam" : "Best regards,\nV-THRIVE Exam Board, AIVAC Vietnam";
  const href = c.path === "mailto" ? `mailto:${process.env.EMAIL_REPLY_TO || "admin@aivac.vn"}` : `${portalUrl()}${c.path}`;
  const map = m.booking && m.kind.startsWith("EXAM_REMINDER") ? mapsUrl(m.booking.center_address, m.booking.center_name) : null;
  const html = shell(`
<p>${esc(hello)}</p><p>${esc(c.lead)}</p>
${d.length ? `<table style="border-collapse:collapse;margin:12px 0">${d.map(([k, v, strong]) => row(k, esc(v), strong)).join("")}</table>` : ""}
${map ? `<p><a href="${esc(map)}" style="color:${BRAND}">${vi ? "Xem bản đồ chỉ đường" : "Open map and directions"}</a></p>` : ""}
${c.notes?.length ? `<ul style="padding-left:20px;margin:12px 0">${c.notes.map((n) => `<li style="margin:4px 0">${esc(n)}</li>`).join("")}</ul>` : ""}
<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:${BRAND};color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:700">${esc(c.button)}</a></p>
<p style="white-space:pre-line">${esc(sign)}</p>`);
  const text = [hello, "", c.lead, "", ...d.map(([k, v]) => `${k}: ${v}`), "", ...(c.notes ?? []).map((n) => `- ${n}`), "", `${c.button}: ${href}`, "", sign].join("\n");
  return { subject: c.subject, html, text };
}

export async function sendLifecycle(m: DueEmail, saved?: EmailCopy[]): Promise<SendResult> {
  return sendEmail({ to: m.to, ...renderLifecycle(m, saved), idempotencyKey: `lifecycle-${m.id}` });
}
