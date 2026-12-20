/** Trang quản trị Ngôn ngữ và bản dịch (chỉ nhân sự xem). */
const tlVi = {
  tl: {
    nav: "Ngôn ngữ và bản dịch", title: "Ngôn ngữ và bản dịch",
    lead: "Trang thi có 15 ngôn ngữ. Tiếng Việt và tiếng Anh có sẵn trong hệ thống; 13 ngôn ngữ còn lại được AI dịch từ tiếng Anh. Giao diện dịch xong là dùng được ngay. Câu hỏi và nhiệm vụ thực hành chỉ hiện cho thí sinh sau khi người duyệt kiểm tra và bấm Duyệt; câu chưa duyệt hiện bằng tiếng Anh.",
    notReady: "Phần database cho 15 ngôn ngữ (app_16) chưa được áp dụng; trang thi vẫn chạy tiếng Việt và tiếng Anh.",
    noKey: "Máy chủ chưa có ANTHROPIC_API_KEY nên chưa dịch bằng AI được.",
    language: "Ngôn ngữ", ui: "Giao diện", items: "Câu hỏi (đã duyệt / đã dịch / tổng)", tasks: "Nhiệm vụ thực hành (đã duyệt / đã dịch / tổng)",
    builtIn: "có sẵn", review: "Xem và duyệt",
    translateUi: "AI dịch giao diện", translateItems: "AI dịch câu hỏi chưa dịch", translateTasks: "AI dịch nhiệm vụ chưa dịch",
    translateAllUi: "AI dịch giao diện cho cả 13 ngôn ngữ", running: "Đang dịch… {done}/{total}", done: "Xong: {n} mục.", failed: "Lỗi: {msg}",
    uiNote: "Phần dành cho nhân sự (chấm thi, tài chính, quản trị) giữ tiếng Anh với các ngôn ngữ thêm mới. Email xác nhận gửi tiếng Anh cho thí sinh chọn ngôn ngữ khác tiếng Việt.",
    reviewTitle: "Bản dịch {lang}", back: "← Ngôn ngữ và bản dịch",
    tabItems: "Câu hỏi", tabTasks: "Nhiệm vụ thực hành",
    fAll: "Tất cả", fMissing: "Chưa dịch", fDraft: "Chờ duyệt", fApproved: "Đã duyệt", stage: "Giai đoạn", search: "Tìm mã hoặc nội dung", filter: "Lọc",
    source: "Bản gốc (tiếng Anh)", target: "Bản dịch", stem: "Câu hỏi", exhibit: "Tư liệu kèm", option: "Phương án {k}",
    title2: "Tên nhiệm vụ", scenario: "Tình huống", expected: "Sản phẩm cần nộp", prohibited: "Không được làm",
    stMissing: "Chưa dịch", stDraft: "AI dịch, chờ duyệt", stReviewed: "Đã sửa, chờ duyệt", stApproved: "Đã duyệt",
    aiOne: "AI dịch", save: "Lưu nháp", approve: "Lưu và duyệt", approved: "Đã duyệt.", savedDraft: "Đã lưu nháp.",
    approveNote: "Duyệt nghĩa là bạn đã đối chiếu với bản gốc: đúng nghĩa, không gợi ý đáp án, các phương án vẫn tương đương nhau.",
    placeholderLost: "Bản dịch thiếu ký hiệu {list}.", empty: "Không có mục nào khớp bộ lọc.", page: "Trang {n}/{total}",
    errRole: "Tài khoản của bạn không có quyền sửa bản dịch (cần PRODUCT_OWNER, TECH_LEAD hoặc PSYCHOMETRIC_LEAD).",
  },
};
export default tlVi;
