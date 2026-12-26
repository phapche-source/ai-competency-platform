/** Public information pages and the staff page that manages them (pub.a*). */
const publicVi = {
  pub: {
    nav: "Thông tin thi", title: "Thông tin kỳ thi", lead: "Đặc tả bài thi, câu mẫu, sổ tay, quy chế và lịch thi. Xem tự do, không cần đăng nhập.",
    spec: "Đặc tả bài thi theo nhóm", samples: "Câu mẫu và nhiệm vụ mẫu", samplesLead: "Câu hỏi viết riêng để làm quen, không lấy từ đề thi.", handbook: "Sổ tay thí sinh", rules: "Quy chế thi", faq: "Câu hỏi thường gặp", schedule: "Lịch thi", scheduleLead: "Các ca còn nhận đăng ký.",
    soon: "Nội dung đang được duyệt và sẽ sớm được đăng.", version: "Bản {v}, đăng ngày {d}", facts: "Bài lý thuyết", items: "{n} câu", minutes: "{n} phút", domains: "Số câu theo miền", domain: "Miền {d}", bands: "Điểm lý thuyết và bậc được thi", bandRow: "Từ {n} câu đúng: thi thực hành đến {l}", levels: "Bài thực hành", level: "Bậc", duration: "Thời gian", pass: "Mức đạt", over: "trên {n}%", provisional: "Các ngưỡng đang áp dụng tạm thời, có thể được USAII điều chỉnh.",
    showKey: "Xem đáp án", key: "Đáp án {k}", tasks: "Nhiệm vụ thực hành mẫu", questions: "Câu trắc nghiệm mẫu", register: "Đăng ký dự thi", date: "Ngày", session: "Ca thi", venue: "Điểm thi", seats: "Còn chỗ", noSlots: "Hiện chưa có ca nào nhận đăng ký.", city: "Tỉnh, thành", all: "Tất cả", filter: "Lọc", search: "Tìm câu hỏi", ask: "Chưa thấy câu trả lời? Gửi email tới admin@aivac.vn.",
    aNav: "Trang công khai", aTitle: "Nội dung công khai", aLead: "Sửa ở đây là sửa bản làm việc. Trang công khai chỉ đổi khi một người khác bấm Đăng.", aKind: "Loại", kSPEC: "Đặc tả bài thi", kSAMPLE_TASK: "Nhiệm vụ mẫu", kHANDBOOK: "Sổ tay", kREGULATION: "Quy chế", kFAQ: "Câu hỏi thường gặp",
    aNew: "Thêm nội dung", aSlug: "Đường dẫn", aSlugHint: "Chữ thường không dấu, số và dấu gạch ngang.", aTitleVi: "Tiêu đề tiếng Việt", aTitleEn: "Tiêu đề tiếng Anh", aBodyVi: "Nội dung tiếng Việt", aBodyEn: "Nội dung tiếng Anh", aBodyHint: "Dùng ## cho tiêu đề nhỏ, - cho gạch đầu dòng.", aSort: "Thứ tự", aSave: "Lưu bản làm việc", aPreview: "Xem trước", aVersions: "Các bản đã đăng", aRestore: "Lấy lại bản này", aPublish: "Đăng", aPublishNote: "Ghi chú thay đổi", aRetire: "Gỡ khỏi trang công khai", aRetireAsk: "Gỡ nội dung này khỏi trang công khai?", aSelf: "Bạn là người sửa cuối nên cần một người khác đăng.", aNoEn: "Chưa có tiếng Anh", aSamples: "Câu trắc nghiệm mẫu được quản lý ở mục Học liệu.", aOpen: "Mở trang công khai", aBy: "{u} sửa {d}",
    sDRAFT: "Chưa đăng", sLIVE: "Đang đăng", sDIRTY: "Có sửa chưa đăng", sRETIRED: "Đã gỡ",
    e: { BAD_SLUG: "Đường dẫn chỉ gồm chữ thường không dấu, số và dấu gạch ngang.", SLUG_TAKEN: "Đường dẫn này đã có.", NOTHING_NEW: "Không có thay đổi nào để đăng." },
  },
};
export default publicVi;
