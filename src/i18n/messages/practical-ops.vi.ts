/** Bài thực hành: tệp và biên nhận (pf, thí sinh cũng thấy), hội đồng bảo vệ và nộp lại (pr, chỉ nhân sự). */
const practicalOpsVi = {
  pf: {
    hint: "Loại tệp: {exts}. Tối đa {mb} MB mỗi tệp.", refused: "Hệ thống không nhận tệp này.", pii: "Tệp có vẻ chứa số CCCD, số thẻ hoặc mật khẩu. Hãy che đi rồi tải lại nếu không cần cho bài làm.", held: "Tệp này đang được cách ly.",
    f: {
      PROGRAM: "Đây là chương trình chạy được.", MALWARE: "Tệp có mã độc.", NOT_WHAT_IT_SAYS: "Nội dung không đúng với đuôi tệp.", MACRO: "Tệp có macro. Hãy lưu lại không kèm macro.", PDF_LAUNCH: "PDF có lệnh mở chương trình.", PDF_SCRIPT: "PDF có mã chạy tự động.", PDF_ATTACHMENT: "PDF có tệp đính kèm bên trong.",
      ENCRYPTED: "Tệp được đặt mật khẩu.", ZIP_BOMB: "Tệp nén bung ra quá lớn.", PROGRAM_IN_ZIP: "Trong tệp nén có chương trình chạy được.", NESTED_ZIP: "Trong tệp nén có tệp nén khác.", EMBEDDED_OBJECT: "Tài liệu có đối tượng nhúng.", DAMAGED: "Tệp bị hỏng.", PII_CCCD: "Có số giống số CCCD.", PII_CARD: "Có số giống số thẻ ngân hàng.", SECRET: "Có khóa truy cập hoặc mật khẩu.",
    },
    receipt: "Biên nhận nộp bài", receiptLead: "Biên nhận do hệ thống lập lúc bạn nộp. Mã kiểm tra cho biết tệp có bị thay đổi sau khi nộp hay không.", code: "Mã bài thi", name: "Thí sinh", level: "Bậc", at: "Nộp lúc", text: "Phần viết", chars: "{n} ký tự", file: "Tệp", size: "Dung lượng", sum: "Mã SHA-256", manifest: "Mã biên nhận", version: "Lần nộp {n}", none: "Bài này được nộp trước khi có biên nhận tự động.", print: "In biên nhận",
  },
  pr: {
    navFiles: "Tệp bài thi", navRedo: "Nộp lại bài thực hành",
    filesLead: "Mỗi tệp được kiểm tra lúc thí sinh tải lên và kiểm tra lại mỗi khi người chấm mở. Tệp nguy hiểm bị giữ lại, không ai mở được cho đến khi Hội đồng cho phép.", virus: "Kiểm tra theo nội dung: chương trình giả dạng, macro, PDF có mã, tệp nén bất thường, dữ liệu cá nhân. Chưa kết nối phần mềm diệt vi-rút nên chưa nhận diện vi-rút theo mẫu.", virusOn: "Đã khai báo máy chủ diệt vi-rút ClamAV.",
    checked: "{n} tệp đã được kiểm tra lại", unchecked: "{n} tệp chưa kiểm tra lại", check: "Kiểm tra 20 tệp tiếp theo", checkedNow: "Đã kiểm tra {n} tệp, giữ lại {b} tệp.", overdue: "{n} tệp đã quá thời hạn lưu.",
    policy: "Quy định tệp nộp", maxMb: "Dung lượng tối đa mỗi tệp (MB, không quá 20)", exts: "Đuôi tệp được nhận, cách nhau bằng dấu phẩy", keep: "Thời gian lưu bài nộp (tháng)",
    held: "Tệp cần xem", v: { BLOCKED: "Đang giữ", FLAGGED: "Cần chú ý", CLEAN: "Bình thường" }, changed: "Tệp khác với lúc thí sinh tải lên", release: "Cho mở tệp này", releaseWhy: "Lý do cho mở (ít nhất 10 ký tự)", released: "Đã cho mở: {why} ({who})", task: "nhiệm vụ {n}",
    panelOpen: "Hội đồng và biên bản bảo vệ", panelTitle: "Bảo vệ sản phẩm", panel: "Hội đồng", panelNeed: "Bậc {l} cần ít nhất {n} thành viên. Người đã cho điểm ở đây không ký kết luận của bài này.", add: "Thêm thành viên", remove: "Bớt", marked: "Đã cho điểm", toMark: "Chưa cho điểm", closed: "Đã kết luận", work: "Bài nộp", meeting: "Lịch bảo vệ", round: "Lần bảo vệ {n}",
    mark: "Cho điểm", critical: "Có lỗi nghiêm trọng (không hiểu bài của mình, gian dối, gây hại)", comment: "Nhận xét (ít nhất 10 ký tự)", hidden: "Điểm của thành viên khác hiện ra sau khi bạn đã cho điểm.",
    minutes: "Biên bản", questions: "Câu hỏi và phần trả lời", conclusion: "Kết luận", c: { PASS: "Đạt", FAIL: "Không đạt", REDO: "Bảo vệ lại" }, note: "Căn cứ kết luận", conclude: "Chốt biên bản", waitDefense: "Chờ hội đồng bảo vệ", failDefense: "Không đạt phần bảo vệ", myPanels: "Buổi bảo vệ bạn tham gia",
    redoLead: "Chỉ mở lại một nhiệm vụ khi có lý do chính đáng (lỗi hệ thống, tệp hỏng) và chưa ai chấm. Vận hành đề xuất, Hội đồng duyệt. Bản đã nộp được giữ nguyên.", find: "Tìm theo tên hoặc mã bài thi", findBtn: "Tìm", propose: "Đề xuất cho nộp lại", hours: "Thời gian làm lại (giờ)", why: "Lý do", st: { PROPOSED: "Chờ duyệt", APPROVED: "Đã duyệt", REJECTED: "Không duyệt", WITHDRAWN: "Đã rút" }, submitted: "Nộp lúc {at}",
    run: "Chạy lại mã Python", runNote: "Mã chạy trong khung kín trên máy bạn, không có mạng, chỉ có thư viện chuẩn của Python, dừng sau 60 giây.", running: "Đang chạy…", runTimeout: "Đã dừng vì chạy quá 60 giây.", runEmpty: "Mã chạy xong và không in ra gì.",
  },
};
export default practicalOpsVi;
