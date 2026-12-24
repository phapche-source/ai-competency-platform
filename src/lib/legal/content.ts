/** Privacy policy and terms (v2026-12). Vietnamese is authoritative; other languages show English. */
export type LegalDoc = { title: string; updated: string; intro: string; sections: { h: string; p: string[] }[] };

const COMPANY_VI = "Công ty TNHH AIVAC Việt Nam (AIVAC), trụ sở Lô E52, Khu 3HA, đường Đức Diễn, phường Phú Diễn, TP. Hà Nội; email admin@aivac.vn; điện thoại 0786 751 313";
const COMPANY_EN = "AIVAC Vietnam Co., Ltd. (AIVAC), Lot E52, Zone 3HA, Duc Dien Street, Phu Dien Ward, Hanoi; email admin@aivac.vn; phone +84 786 751 313";

export const privacy: Record<"vi" | "en", LegalDoc> = {
  vi: {
    title: "Chính sách bảo vệ dữ liệu cá nhân", updated: "Cập nhật: 24/12/2026 · Phiên bản 2026-12",
    intro: `Chính sách này giải thích cách ${COMPANY_VI} thu thập, sử dụng và bảo vệ dữ liệu cá nhân của thí sinh khi đăng ký và dự thi đánh giá năng lực AI V-THRIVE tại thi.aivac.com.vn, theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP.`,
    sections: [
      { h: "1. Dữ liệu chúng tôi thu thập", p: [
        "Dữ liệu cơ bản: họ tên, ngày sinh, số điện thoại, email, đối tượng dự thi, lịch và điểm thi đã chọn; thông tin người giám hộ nếu thí sinh dưới 18 tuổi.",
        "Dữ liệu nhạy cảm: ảnh chân dung, ảnh hai mặt Căn cước công dân (CCCD), đặc điểm khuôn mặt dùng để đối chiếu, ảnh và nhật ký giám sát trong lúc làm bài. Số CCCD chỉ lưu dạng mã hóa một chiều và 4 số cuối.",
        "Dữ liệu bài thi: câu trả lời, bài làm thực hành, điểm, kết quả và chứng chỉ.",
        "Dữ liệu thanh toán: mã giao dịch, số tiền, tên người chuyển do ngân hàng cung cấp. Chúng tôi không thu thập số thẻ hay mật khẩu ngân hàng.",
      ] },
      { h: "2. Mục đích xử lý", p: [
        "Xác minh danh tính thí sinh khi đăng ký, khi check-in và trong suốt bài thi, để bảo đảm đúng người dự thi.",
        "Tổ chức thi, chấm thi, công bố kết quả, cấp và xác minh chứng chỉ; giải quyết phúc khảo và khiếu nại.",
        "Xác nhận lệ phí và gửi thư thông báo (xác nhận đăng ký, lịch thi, kết quả).",
        "Chúng tôi không dùng dữ liệu của bạn cho quảng cáo và không bán dữ liệu cho bên thứ ba.",
      ] },
      { h: "3. Đơn vị cùng xử lý dữ liệu", p: [
        "Dữ liệu được lưu trên hạ tầng đám mây Supabase (máy chủ tại Singapore) và ứng dụng chạy trên Railway (Singapore).",
        "Đối chiếu khuôn mặt dùng dịch vụ Amazon Rekognition (AWS, khu vực Singapore); ảnh chỉ được gửi để so sánh và không được AWS lưu lại.",
        "Đọc thông tin trên ảnh CCCD để tự điền form dùng dịch vụ AI của Anthropic; ảnh không được dùng để huấn luyện mô hình.",
        "Thư điện tử gửi qua Resend. Đối tác học thuật USAII chỉ nhận dữ liệu bài thi đã ẩn danh khi cần thẩm định đề.",
        "Việc chuyển dữ liệu ra nước ngoài được thực hiện theo Điều 20 Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP.",
      ] },
      { h: "4. Thời gian lưu trữ", p: [
        "Ảnh chân dung, ảnh CCCD và ảnh giám sát: lưu 12 tháng kể từ ngày thi để phục vụ phúc khảo, sau đó xóa vĩnh viễn.",
        "Kết quả và hồ sơ chứng chỉ: lưu trong thời hạn hiệu lực của chứng chỉ và theo quy định lưu trữ hồ sơ thi.",
        "Dữ liệu thanh toán: lưu theo quy định pháp luật về kế toán.",
      ] },
      { h: "5. Bảo mật", p: [
        "Ảnh và giấy tờ lưu trong kho riêng tư theo mã thí sinh; chỉ cán bộ khảo thí được giao quyền mới xem được và mọi lần xem, duyệt đều được ghi nhật ký.",
        "Kết nối được mã hóa (HTTPS); quyền truy cập cơ sở dữ liệu được kiểm soát theo từng vai trò.",
      ] },
      { h: "6. Quyền của bạn", p: [
        "Bạn có quyền được biết, đồng ý hoặc rút lại sự đồng ý, truy cập, chỉnh sửa, yêu cầu xóa, hạn chế xử lý, phản đối xử lý và khiếu nại theo Điều 4 Luật 91/2025/QH15.",
        "Rút lại đồng ý xử lý ảnh khuôn mặt hoặc CCCD trước ngày thi đồng nghĩa với việc không thể xác minh danh tính để dự thi; lệ phí được xử lý theo chính sách hủy và hoàn phí.",
        "Gửi yêu cầu tới admin@aivac.vn; chúng tôi phản hồi trong 2 ngày làm việc, thực hiện việc xem và chỉnh sửa trong 10 ngày, rút lại đồng ý và hạn chế xử lý trong 15 ngày, xóa trong 20 ngày.",
      ] },
      { h: "7. Thí sinh dưới 18 tuổi", p: ["Thí sinh dưới 18 tuổi cần cha mẹ hoặc người giám hộ đồng ý khi đăng ký."] },
      { h: "8. Liên hệ", p: [COMPANY_VI + "."] },
    ],
  },
  en: {
    title: "Personal data protection policy", updated: "Updated 24 Dec 2026 · Version 2026-12",
    intro: `This policy explains how ${COMPANY_EN} collects, uses and protects candidates' personal data when they register for and take the V-THRIVE AI competency assessment at thi.aivac.com.vn, under Vietnam's Personal Data Protection Law 91/2025/QH15 and Decree 356/2025/ND-CP. The Vietnamese version prevails.`,
    sections: [
      { h: "1. Data we collect", p: [
        "Basic data: full name, date of birth, phone, email, candidate group, chosen session and venue; guardian details for candidates under 18.",
        "Sensitive data: portrait photo, photos of both sides of the citizen ID card, facial features used for matching, and proctoring photos and logs during the exam. The ID number is stored only as a one-way hash plus its last 4 digits.",
        "Exam data: answers, practical work, scores, results and credentials.",
        "Payment data: transaction ID, amount and payer name supplied by the bank. We never collect card numbers or banking passwords.",
      ] },
      { h: "2. Purposes", p: [
        "Verifying the candidate's identity at registration, at check-in and during the exam.",
        "Running, marking and reporting the exam; issuing and verifying credentials; handling appeals and complaints.",
        "Confirming fees and sending notifications (registration, schedule, results).",
        "We never use your data for advertising and never sell it.",
      ] },
      { h: "3. Processors", p: [
        "Data is stored on Supabase (Singapore servers); the application runs on Railway (Singapore).",
        "Face matching uses Amazon Rekognition (AWS Singapore); photos are sent only for comparison and are not stored by AWS.",
        "Reading the ID card to prefill the form uses Anthropic's AI service; images are not used to train models.",
        "Email is sent through Resend. Our academic partner USAII receives only anonymised exam data for item review.",
        "Transfers abroad follow Article 20 of Law 91/2025/QH15 and Decree 356/2025/ND-CP.",
      ] },
      { h: "4. Retention", p: [
        "Portraits, ID photos and proctoring photos: 12 months after the exam (for appeals), then permanently deleted.",
        "Results and credential records: for the credential's validity and as exam-record rules require.",
        "Payment data: as accounting law requires.",
      ] },
      { h: "5. Security", p: [
        "Photos and documents are kept in private storage by candidate code; only authorised exam staff can view them and every view or decision is logged.",
        "Connections are encrypted (HTTPS); database access is controlled per role.",
      ] },
      { h: "6. Your rights", p: [
        "You may be informed, consent or withdraw consent, access, correct, request deletion, restrict or object to processing, and complain, under Article 4 of Law 91/2025/QH15.",
        "Withdrawing consent to face or ID processing before the exam means your identity cannot be verified for the exam; fees follow the cancellation and refund policy.",
        "Write to admin@aivac.vn; we reply within 2 working days and complete access and correction within 10 days, withdrawal and restriction within 15 days, and deletion within 20 days.",
      ] },
      { h: "7. Candidates under 18", p: ["A parent or guardian must consent at registration."] },
      { h: "8. Contact", p: [COMPANY_EN + "."] },
    ],
  },
};

export const terms: Record<"vi" | "en", LegalDoc> = {
  vi: {
    title: "Điều khoản sử dụng và dự thi", updated: "Cập nhật: 24/12/2026 · Phiên bản 2026-12",
    intro: `Các điều khoản này áp dụng khi bạn tạo tài khoản, đăng ký và dự thi trên thi.aivac.com.vn do ${COMPANY_VI} vận hành.`,
    sections: [
      { h: "1. Tài khoản", p: [
        "Mỗi thí sinh dùng một tài khoản bằng email của chính mình, giữ bí mật mật khẩu và chịu trách nhiệm về hoạt động trên tài khoản.",
        "Thông tin và ảnh khai khi đăng ký phải đúng sự thật và là của chính thí sinh.",
      ] },
      { h: "2. Đăng ký và giữ chỗ", p: [
        "Chỗ thi được giữ 24 giờ sau khi gửi đăng ký. Đăng ký chỉ được xác nhận khi AIVAC nhận đủ lệ phí với đúng nội dung chuyển khoản.",
        "Đăng ký đóng trước ngày thi 3 ngày. AIVAC có thể đổi phòng, ca hoặc điểm thi vì lý do bất khả kháng và sẽ báo trước qua email.",
      ] },
      { h: "3. Lệ phí, hủy và hoàn phí", p: [
        "Mức lệ phí hiển thị trên trang đăng ký. Lần thi lại đầu tiên cho cùng nhóm đối tượng, sau khi đã dự thi và chưa đạt, được giảm 10% lệ phí.",
        "Hủy trước ngày thi ít nhất 14 ngày làm việc: hoàn 100% lệ phí (trừ phí chuyển khoản nếu có). Hủy trước 7 đến 13 ngày làm việc: hoàn 50%. Hủy dưới 7 ngày làm việc hoặc vắng mặt: không hoàn phí.",
        "Điều kiện đầy đủ về đổi lịch, hủy và hoàn phí theo Chính sách hủy & hoàn tiền của AIVAC công bố tại aivac.vn/chinh-sach-huy-doi-hoan-tien.",
      ] },
      { h: "4. Quy chế thi", p: [
        "Thí sinh xuất trình CCCD gốc, đồng ý chụp ảnh khuôn mặt để đối chiếu khi check-in và trong lúc làm bài.",
        "Hành vi gian lận (thi hộ, dùng tài liệu hoặc thiết bị không được phép, sao chép, phát tán đề) bị đình chỉ thi, hủy kết quả và có thể bị cấm dự thi.",
        "Đề thi thuộc sở hữu của AIVAC và đối tác; thí sinh không được sao chép hay chia sẻ.",
      ] },
      { h: "5. Kết quả và chứng chỉ", p: [
        "Kết quả do Hội đồng thi kết luận. Chứng chỉ có mã xác minh công khai tại thi.aivac.com.vn/xac-minh. Thí sinh có quyền phúc khảo theo hướng dẫn trong thư báo kết quả.",
      ] },
      { h: "6. Dữ liệu cá nhân", p: ["Dữ liệu cá nhân được xử lý theo Chính sách bảo vệ dữ liệu cá nhân."] },
      { h: "7. Liên hệ và giải quyết tranh chấp", p: ["Mọi thắc mắc gửi admin@aivac.vn. Tranh chấp được giải quyết theo pháp luật Việt Nam."] },
    ],
  },
  en: {
    title: "Terms of use and exam rules", updated: "Updated 24 Dec 2026 · Version 2026-12",
    intro: `These terms apply when you create an account, register and take an exam at thi.aivac.com.vn, operated by ${COMPANY_EN}. The Vietnamese version prevails.`,
    sections: [
      { h: "1. Account", p: [
        "Each candidate uses one account with their own email, keeps the password secret and is responsible for activity on the account.",
        "Information and photos submitted must be true and of the candidate.",
      ] },
      { h: "2. Registration and reservation", p: [
        "A seat is held for 24 hours after submitting. Registration is confirmed only when AIVAC receives the full fee with the exact transfer description.",
        "Registration closes 3 days before the exam. AIVAC may change room, session or venue for reasons beyond its control and will notify by email.",
      ] },
      { h: "3. Fees, cancellation and refunds", p: [
        "The fee is shown on the registration page. Your first retake for the same candidate group, after sitting the exam without passing, is 10% off.",
        "Cancelling at least 14 working days before the exam: 100% refund (less any bank transfer fee). 7 to 13 working days before: 50%. Under 7 working days, or not attending: no refund.",
        "Full rescheduling, cancellation and refund terms follow AIVAC's Cancellation & Refund Policy published at aivac.vn/chinh-sach-huy-doi-hoan-tien.",
      ] },
      { h: "4. Exam rules", p: [
        "Candidates show their original ID card and agree to face photos for matching at check-in and during the exam.",
        "Cheating (impersonation, unauthorised materials or devices, copying or sharing items) leads to disqualification, cancelled results and possible bans.",
        "Exam content belongs to AIVAC and its partners and must not be copied or shared.",
      ] },
      { h: "5. Results and credentials", p: [
        "The Exam Board decides results. Credentials carry a public verification code at thi.aivac.com.vn/xac-minh. Candidates may appeal as described in the results email.",
      ] },
      { h: "6. Personal data", p: ["Personal data is processed under the Personal Data Protection Policy."] },
      { h: "7. Contact and disputes", p: ["Questions: admin@aivac.vn. Disputes are governed by Vietnamese law."] },
    ],
  },
};
