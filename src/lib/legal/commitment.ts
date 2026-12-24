/**
 * Personal-data commitment and consent form (v2026-12), under Law 91/2025/QH15 and Decree 356/2025/ND-CP.
 * Shown to candidates at /cam-ket-du-lieu and printed for signing by commitment-pdf.ts (Vietnamese only).
 */
export const COMMITMENT_VERSION = "2026-12";

export type Commitment = {
  title: string; subtitle: string; basis: string;
  receiver: { h: string; p: string };
  data: { h: string; p: string[] };
  purposes: { h: string; lead: string; rows: string[]; note: string };
  storage: { h: string; p: string[] };
  rights: { h: string; p: string[] };
  candidate: { h: string; p: string[] };
  aivac: { h: string; p: string[] };
};

export const commitment: Record<"vi" | "en", Commitment> = {
  vi: {
    title: "Bản cam kết cung cấp và xử lý dữ liệu cá nhân",
    subtitle: "Dành cho thí sinh dự thi đánh giá năng lực AI V-THRIVE",
    basis: "Căn cứ Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định số 356/2025/NĐ-CP.",
    receiver: {
      h: "Bên nhận và kiểm soát dữ liệu",
      p: "Công ty TNHH AIVAC Việt Nam (AIVAC), Lô E52, Khu 3HA, đường Đức Diễn, phường Phú Diễn, TP. Hà Nội. Điện thoại 0786 751 313, email admin@aivac.vn.",
    },
    data: {
      h: "Dữ liệu thí sinh cung cấp",
      p: [
        "Dữ liệu cơ bản: họ tên, ngày sinh, số điện thoại, email, số Căn cước công dân (CCCD), ảnh chân dung, lịch thi, bài làm và kết quả thi; thông tin người giám hộ nếu thí sinh dưới 18 tuổi.",
        "Dữ liệu nhạy cảm: ảnh hai mặt thẻ CCCD, đặc điểm khuôn mặt dùng để đối chiếu (sinh trắc học), hình ảnh, âm thanh và nhật ký thao tác ghi trong lúc thi. AIVAC thông báo rõ đây là dữ liệu cá nhân nhạy cảm theo quy định của pháp luật.",
      ],
    },
    purposes: {
      h: "Mục đích xử lý và sự đồng ý",
      lead: "Thí sinh đánh dấu cho từng mục đích:",
      rows: [
        "Đăng ký, tổ chức thi, chấm thi, báo kết quả, cấp và xác minh chứng chỉ, giải quyết phúc khảo.",
        "Lưu và đọc ảnh CCCD để kiểm tra thông tin đăng ký (dữ liệu nhạy cảm).",
        "So khuôn mặt với ảnh đã nộp khi đăng ký, khi check-in và trong lúc thi (dữ liệu nhạy cảm).",
        "Ghi hình ảnh, âm thanh và nhật ký thao tác trong lúc thi để giám sát (dữ liệu nhạy cảm).",
        "Lưu và xử lý dữ liệu trên máy chủ đặt ở nước ngoài của các nhà cung cấp nêu tại mục 5.",
      ],
      note: "Các mục đích trên đều cần cho việc tổ chức thi. Nếu không đồng ý, AIVAC không thể xác minh danh tính và tổ chức thi cho thí sinh. AIVAC không dùng dữ liệu để quảng cáo và không bán dữ liệu.",
    },
    storage: {
      h: "Lưu trữ và chuyển dữ liệu",
      p: [
        "Ảnh chân dung, ảnh CCCD và dữ liệu giám sát được xóa sau 12 tháng kể từ ngày thi. Kết quả và hồ sơ chứng chỉ được lưu trong thời hạn hiệu lực của chứng chỉ. Bản cam kết này được lưu để chứng minh sự đồng ý.",
        "Nhà cung cấp cùng xử lý: Supabase và Railway (lưu trữ, vận hành hệ thống), Amazon Web Services (so khuôn mặt), Anthropic (đọc thông tin trên CCCD), Resend (gửi thư).",
      ],
    },
    rights: {
      h: "Quyền của thí sinh",
      p: [
        "Thí sinh có quyền được biết, đồng ý, không đồng ý hoặc rút lại sự đồng ý; xem, chỉnh sửa, yêu cầu cung cấp, xóa, hạn chế hoặc phản đối xử lý dữ liệu; khiếu nại, khởi kiện và yêu cầu bồi thường theo pháp luật.",
        "Gửi yêu cầu bằng văn bản hoặc email tới AIVAC. AIVAC phản hồi trong 2 ngày làm việc, thực hiện việc xem và chỉnh sửa trong 10 ngày, rút lại đồng ý và hạn chế xử lý trong 15 ngày, xóa trong 20 ngày. Việc rút lại đồng ý không ảnh hưởng tới phần dữ liệu đã xử lý trước đó.",
      ],
    },
    candidate: {
      h: "Cam kết của thí sinh",
      p: [
        "Thông tin, ảnh và giấy tờ đã cung cấp là đúng sự thật, là của chính tôi; ảnh chân dung được chụp trong 6 tháng gần nhất.",
        "Tôi báo ngay cho AIVAC khi thông tin thay đổi và chịu trách nhiệm trước pháp luật nếu cung cấp thông tin giả hoặc nhờ người thi hộ.",
        "Tôi đã đọc, hiểu nội dung bản cam kết này và tự nguyện cung cấp dữ liệu.",
      ],
    },
    aivac: {
      h: "Cam kết của AIVAC",
      p: [
        "Chỉ xử lý dữ liệu đúng các mục đích đã được đồng ý; chỉ cán bộ được giao quyền mới xem được ảnh và giấy tờ.",
        "Áp dụng biện pháp bảo mật theo quy định, thông báo khi xảy ra vi phạm dữ liệu và chịu trách nhiệm theo pháp luật.",
      ],
    },
  },
  en: {
    title: "Personal data commitment and consent",
    subtitle: "For candidates taking the V-THRIVE AI competency assessment",
    basis: "Under Vietnam's Personal Data Protection Law 91/2025/QH15 and Decree 356/2025/ND-CP. The Vietnamese version prevails.",
    receiver: {
      h: "Data controller",
      p: "AIVAC Vietnam Co., Ltd. (AIVAC), Lot E52, Zone 3HA, Duc Dien Street, Phu Dien Ward, Hanoi. Phone +84 786 751 313, email admin@aivac.vn.",
    },
    data: {
      h: "Data you provide",
      p: [
        "Basic data: full name, date of birth, phone, email, citizen ID number, portrait photo, exam schedule, answers and results; guardian details for candidates under 18.",
        "Sensitive data: photos of both sides of the ID card, facial features used for matching (biometrics), and images, audio and activity logs recorded during the exam. AIVAC informs you that these are sensitive personal data under the law.",
      ],
    },
    purposes: {
      h: "Purposes and consent",
      lead: "On the paper form you tick each purpose:",
      rows: [
        "Registration, running and marking the exam, reporting results, issuing and verifying certificates, handling appeals.",
        "Storing and reading ID card photos to check registration details (sensitive data).",
        "Matching your face with the submitted photo at registration, check-in and during the exam (sensitive data).",
        "Recording images, audio and activity logs during the exam for proctoring (sensitive data).",
        "Storing and processing data on servers abroad run by the providers listed in section 5.",
      ],
      note: "All these purposes are needed to run the exam. Without consent, AIVAC cannot verify your identity or let you sit the exam. AIVAC does not use your data for advertising and does not sell it.",
    },
    storage: {
      h: "Retention and transfer",
      p: [
        "Portraits, ID photos and proctoring data are deleted 12 months after the exam. Results and certificate records are kept while the certificate is valid. This form is kept as proof of consent.",
        "Processors: Supabase and Railway (storage and hosting), Amazon Web Services (face matching), Anthropic (reading the ID card), Resend (email).",
      ],
    },
    rights: {
      h: "Your rights",
      p: [
        "You may be informed, consent, refuse or withdraw consent; view, correct, obtain, delete, restrict or object to processing of your data; and complain, sue and claim damages under the law.",
        "Send requests in writing or by email to AIVAC. AIVAC replies within 2 working days and completes access and correction within 10 days, withdrawal and restriction within 15 days, and deletion within 20 days. Withdrawal does not affect processing already carried out.",
      ],
    },
    candidate: {
      h: "Your commitment",
      p: [
        "The information, photos and documents provided are true and are my own; the portrait was taken within the last 6 months.",
        "I will tell AIVAC promptly if my details change, and I am legally responsible for false information or impersonation.",
        "I have read and understood this form and provide my data voluntarily.",
      ],
    },
    aivac: {
      h: "AIVAC's commitment",
      p: [
        "Data is processed only for the purposes agreed; only authorised staff can view photos and documents.",
        "AIVAC applies the security measures required by law, gives notice of data breaches and is liable under the law.",
      ],
    },
  },
};
