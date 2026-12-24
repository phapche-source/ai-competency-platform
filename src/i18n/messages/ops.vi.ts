/** Vận hành: danh sách theo đơn vị, sửa câu hỏi, khoá tài khoản, trang ký, đồng hồ thi. */
const opsVi = {
  ops: {
    nav: "Danh sách theo đơn vị", title: "Nhập danh sách thí sinh theo đơn vị",
    lead: "Chọn đơn vị và ca thi, tải tệp Excel, kiểm tra từng dòng rồi mới xác nhận. Chỉ các dòng hợp lệ được giữ chỗ.",
    org: "Đơn vị", orgPick: "Chọn đơn vị", orgNew: "Thêm đơn vị mới", orgCode: "Mã đơn vị", orgName: "Tên đơn vị", orgEmail: "Email liên hệ", orgPhone: "Điện thoại", orgSave: "Lưu đơn vị", orgSaved: "Đã lưu đơn vị.",
    framework: "Khung đối tượng", slot: "Ca thi", slotPick: "Chọn ca thi", slotLeft: "còn {n} chỗ", file: "Tệp danh sách (.xlsx)",
    template: "Tải tệp mẫu", templateNote: "Các cột: Họ và tên, Email, Điện thoại, Ngày sinh (dd/mm/yyyy), Phụ huynh đồng ý (Có/Không), Họ tên phụ huynh, Điện thoại phụ huynh. Thí sinh dưới 18 tuổi cần có phụ huynh đồng ý.",
    check: "Kiểm tra tệp", confirm: "Xác nhận {n} thí sinh hợp lệ", working: "Đang xử lý…",
    confirmAsk: "Giữ chỗ cho {n} thí sinh, tổng lệ phí {fee}. Đơn vị sẽ nhận thư xác nhận danh sách. Tiếp tục?",
    feeNote: "Lệ phí {fee} mỗi thí sinh. Mỗi chỗ được giữ 24 giờ chờ thanh toán.",
    counts: "{total} dòng: {valid} hợp lệ, {error} có lỗi, {dup} trùng", row: "Dòng", name: "Họ và tên", dob: "Ngày sinh", state: "Kết quả kiểm tra",
    stValid: "Hợp lệ", stError: "Có lỗi", stDup: "Trùng",
    done: "Đã tạo {created} đơn đăng ký, {failed} dòng không tạo được. Mã đợt {code}, tổng lệ phí {fee}.",
    missingCols: "Tệp thiếu cột: {list}", noRows: "Tệp không có dòng thí sinh nào.", tooMany: "Mỗi lần nhập tối đa {n} thí sinh.", badFile: "Không đọc được tệp. Hãy dùng tệp .xlsx nhỏ hơn 5 MB.", badInput: "Hãy chọn đủ đơn vị, khung, ca thi và tệp.",
    capacity: "Ca thi này chỉ còn {n} chỗ, ít hơn số thí sinh hợp lệ. Các dòng vượt chỗ sẽ không giữ được.",
    e: {
      MISSING_FULL_NAME: "thiếu họ tên", MISSING_EMAIL: "thiếu email", INVALID_EMAIL: "email sai", MISSING_PHONE: "thiếu điện thoại", MISSING_DATE_OF_BIRTH: "ngày sinh thiếu hoặc sai", INVALID_DATE_OF_BIRTH: "ngày sinh không hợp lệ",
      PARENT_CONSENT_REQUIRED: "cần phụ huynh đồng ý", GUARDIAN_CONSENT_REQUIRED: "dưới 18 tuổi, cần phụ huynh đồng ý", DUPLICATE_EMAIL_IN_FILE: "trùng email trong tệp", DUPLICATE_EMAIL_IN_ORG: "đơn vị đã đăng ký email này",
      INVALID_FRAMEWORK: "khung không hợp lệ", INVALID_PROGRAM: "chương trình không hợp lệ",
    },
    itEdit: "Sửa câu này", itTitle: "Sửa câu hỏi", itBack: "← Về trang duyệt câu", itStem: "Câu hỏi", itOption: "Phương án {k}", itWhy: "Vì sao phương án này sai (hoặc đúng)", itKey: "Đáp án đúng", itRationale: "Giải thích đáp án",
    itCognitive: "Mức tư duy", itLicense: "Nguồn và bản quyền", itPolicy: "Quy định dùng AI khi làm bài", itSave: "Lưu câu hỏi", itSaving: "Đang lưu…", itSaved: "Đã lưu, bản {v}.{r}.",
    itNewVersion: "Câu này đang ở trạng thái “{s}”. Khi lưu, hệ thống tạo phiên bản mới ở trạng thái Bản nháp và câu tạm rời khỏi các đề mới cho đến khi được duyệt lại. Bài thi đã phát vẫn chấm theo đáp án cũ.",
    itOnlyMcq: "Trang này chỉ sửa được câu một đáp án đúng.", itConflict: "Câu vừa được người khác sửa. Hãy tải lại trang rồi sửa tiếp.", itNoRight: "Bạn chỉ sửa được câu do mình soạn.", itInvalid: "Câu chưa hợp lệ: {list}", itReviewNote: "Góp ý gần nhất: {note}",
    s: {
      option_empty: "phương án trống", option_count_must_be_4: "cần đủ 4 phương án", option_duplicate: "phương án trùng nhau", rationale_vi_required: "thiếu giải thích đáp án tiếng Việt", option_rationale_required: "thiếu lý do cho phương án sai",
      single_correct_required: "cần đúng một đáp án", population_framework_required: "thiếu khung đối tượng", stage_code_required_for_f1: "thiếu giai đoạn (F1)", domain_required: "thiếu miền", competency_required: "thiếu năng lực", target_level_required: "thiếu cấp",
      difficulty_class_required: "thiếu độ khó", cognitive_demand_required: "thiếu mức tư duy", stem_vi_required: "thiếu câu hỏi tiếng Việt", stem_en_required: "thiếu câu hỏi tiếng Anh", traceability_required: "chưa gắn chuẩn đầu ra",
      source_license_required: "thiếu nguồn và bản quyền", source_type_required: "thiếu loại nguồn", ai_assistance_policy_required: "thiếu quy định dùng AI", human_review_required_for_ai: "câu do AI soạn phải có người duyệt",
    },
    lock: "Khóa", unlock: "Mở khóa", locked: "Đã khóa", lockReason: "Lý do khóa tài khoản {email}. Người này sẽ bị đăng xuất và không đăng nhập lại được.",
    dcIncomplete: "Thiếu nhiệm vụ, chưa kết luận được", dcStale: "{n} chữ ký cũ không còn tính vì điểm đã đổi hoặc người ký không còn vai Hội đồng.", dcYouSigned: "Bạn đã ký, chờ người thứ hai", dcViewOnly: "Bạn chỉ xem. Việc ký dành cho Hội đồng thi.", dcScoreChanged: "Điểm vừa thay đổi. Hãy xem lại điểm mới rồi ký.",
    ciNotToday: "Thí sinh này thi ngày {date}. Chỉ xác nhận có mặt trong đúng ngày thi.",
    kpiAttempts: "Lượt thi", startingClock: "Đang mở đề thi và bắt đầu tính giờ…", retry: "Thử lại",
    holdNoPhotos: "Bạn đang giữ chỗ {code}, ngày {date} lúc {time}, nhưng ảnh chưa tải lên được. Hãy chọn lại đúng ca và khung đó rồi gửi lại ảnh.", holdExists: "Bạn đang giữ chỗ {code}, ngày {date} lúc {time}. Hãy mở đơn đó ở đầu trang để chuyển khoản.",
  },
};
export default opsVi;
