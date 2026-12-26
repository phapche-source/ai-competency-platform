/** Khung năng lực, ngân hàng câu hỏi nâng cao, ma trận đề và đo lường. */
const acadVi = {
  acad: {
    nav: "Khung năng lực", view: "Xem", add: "Thêm mới", edit: "Sửa", move: "Chuyển bước", status: "Trạng thái", note: "Ghi chú", code: "Mã", codeHint: "Chữ in hoa, số và dấu gạch dưới, bắt đầu bằng chữ.", nameVi: "Tên tiếng Việt", nameEn: "Tên tiếng Anh",
    yes: "Có", no: "Không", using: "Đang dùng", stopped: "Ngừng dùng", before: "Trước", after: "Sau", grade: "Lớp", level: "Cấp độ", competency: "Năng lực", risk: "Mức rủi ro", count: "{n} mục", approvedBy: "Duyệt: {who}",
    pickFirst: "Hãy chọn ít nhất một dòng.", partDone: "Đã xong {n} dòng, {m} dòng chưa được.", allDone: "Đã xong {n} dòng.",
    e: {
      SELF_APPROVAL_DENIED: "Bạn là người soạn hoặc đã xác nhận bước trước, nên cần một người khác duyệt bước này.", WRONG_STEP: "Mục này đang ở bước khác. Hãy tải lại trang rồi thử lại.", BAD_LEVEL_RANGE: "Cấp độ chưa hợp lệ. Cấp thấp nhất không được cao hơn cấp cao nhất.",
      BAD_POPULATION: "Nhóm đối tượng phải là F1 đến F6.", FIXED_LIST: "Danh mục này cố định theo khung V-THRIVE, chỉ sửa được mô tả.", BAD_EVIDENCE_FAMILY: "Không có họ bằng chứng này.", OUTCOME_NOT_FOUND: "Không tìm thấy chuẩn đầu ra.",
      OUTCOME_IN_REVIEW: "Chuẩn đầu ra đang được duyệt nên chưa sửa được. Hãy trả về bản nháp trước.", BAD_RISK: "Hãy chọn mức rủi ro.", STAGE_ONLY_F1: "Khung con theo cấp học bắt buộc với F1 và không dùng cho các nhóm khác.", BAD_COMPETENCY: "Không có năng lực này trong khung.",
      VERSION_OPEN: "Đang có một phiên bản chờ duyệt. Hãy duyệt hoặc từ chối bản đó trước.", BAD_CODE: "Mã chưa đúng dạng.", FRAMEWORK_NOT_FOUND: "Không tìm thấy khung.", SOURCE_REQUIRED: "Cần ghi nguồn văn bản trước khi xác nhận.", RATIONALE_REQUIRED: "Hãy ghi lý do.",
      BAD_PARAM: "Dữ liệu gửi lên chưa hợp lệ.", MISSING_REQUIRED_FIELD: "Còn ô bắt buộc chưa điền.", INVALID_TRANSITION: "Không chuyển được sang bước này.", MAPPING_APPROVED_IMMUTABLE: "Đối sánh đã duyệt nên được giữ nguyên.",
      SME_REVIEW_REQUIRED: "Cần người khác thẩm định chuyên môn trước.",
    },
    st: {
      DRAFT: "Bản nháp", SME_REVIEW: "Thẩm định chuyên môn", LOCALIZATION_REVIEW: "Rà bản dịch", FAIRNESS_ACCESSIBILITY_REVIEW: "Rà công bằng và tiếp cận", APPROVAL: "Chờ phê duyệt", APPROVED: "Đã duyệt", SUPERSEDED: "Đã thay bằng bản mới", RETIRED: "Ngừng dùng",
      IN_REVIEW: "Đang duyệt", REJECTED: "Bị từ chối",
    },
    to: {
      SME_REVIEW: "Gửi thẩm định chuyên môn", APPROVAL: "Đạt thẩm định, chuyển phê duyệt", APPROVED: "Phê duyệt", DRAFT: "Trả về bản nháp", IN_REVIEW: "Gửi duyệt", REJECTED: "Từ chối", REVIEWED: "Đạt rà soát", APPLIED: "Đã thực hiện xong", WITHDRAWN: "Rút yêu cầu",
    },
    risks: { LOW: "Thấp", MODERATE: "Vừa", HIGH: "Cao", CRITICAL: "Rất cao" },
    stage: { PRIMARY: "Tiểu học", LOWER_SECONDARY: "THCS", UPPER_SECONDARY: "THPT" },
    fam: { KNOW: "Hiểu biết", APPLY: "Vận dụng", VERIFY: "Kiểm chứng", DEFEND: "Bảo vệ", JUDGE: "Phán đoán", CREATE: "Sáng tạo", PORTFOLIO: "Hồ sơ sản phẩm", EVIDENCE: "Minh chứng thực hành" },
    claimType: { KNOWLEDGE_CLAIM: "Kiến thức", APPLICATION_CLAIM: "Vận dụng", VERIFICATION_CLAIM: "Kiểm chứng", JUDGEMENT_CLAIM: "Phán đoán", CREATION_CLAIM: "Sáng tạo", ASSURANCE_CLAIM: "Bảo đảm chất lượng", GOVERNANCE_CLAIM: "Quản trị", LEADERSHIP_CLAIM: "Dẫn dắt" },
    mx: {
      tab: "Ma trận và độ phủ", title: "Ma trận năng lực và cấp độ", lead: "Mỗi ô cho biết đã có bao nhiêu chuẩn đầu ra, câu hỏi và nhiệm vụ cho năng lực ở cấp độ đó. Ô màu vàng là chỗ còn trống.",
      outcomes: "chuẩn đầu ra", items: "câu hỏi", tasks: "nhiệm vụ thực hành của miền", rubrics: "Rubric", modules: "Học liệu", short: { outcomes: "CĐR", items: "Câu", tasks: "NV" },
      legend: "Vàng: chưa có chuẩn đầu ra hoặc chưa có câu hỏi. Xanh: đã có cả hai. Xám: ngoài khoảng cấp độ của nhóm. Bấm vào số chuẩn đầu ra để xem danh sách.", gradeList: "Chuẩn đầu ra lớp {g} ({n})",
      gaps: "Danh sách chỗ trống đang theo dõi", noGaps: "Chưa ghi nhận chỗ trống nào cho nhóm này.", gapUpdate: "Cập nhật xử lý",
    },
    gap: { OPEN: "Chưa xử lý", UNDER_REVIEW: "Đang xem xét", ACADEMIC_INPUT_REQUIRED: "Chờ ý kiến chuyên môn", RESOLVED: "Đã xử lý", ACCEPTED_AS_DEFERRED: "Chấp nhận để sau" },
    out: {
      tab: "Chuẩn đầu ra", title: "Chuẩn đầu ra", lead: "Mỗi chuẩn đầu ra gồm người học, hành động quan sát được, bối cảnh, điều kiện chất lượng và minh chứng. Người soạn và người phê duyệt phải là hai người khác nhau.", add: "Thêm chuẩn đầu ra",
      stage: "Khung con theo cấp học", stageHint: "Bắt buộc với F1, để trống với nhóm khác.", subject: "Người học", subjectHint: "Ví dụ: Học sinh lớp 6", action: "Hành động quan sát được", actionHint: "Ví dụ: so sánh, kiểm tra, giải thích", context: "Đối tượng và bối cảnh", quality: "Điều kiện chất lượng", evidence: "Minh chứng mong đợi",
      newVersion: "Bản này đã duyệt. Khi lưu, hệ thống tạo phiên bản mới ở dạng nháp và giữ nguyên bản đang dùng cho đến khi bản mới được duyệt.", version: "Tạo phiên bản mới", apply: "Chuyển các dòng đã chọn", move: "Bước tiếp theo", links: "{c} tuyên bố năng lực, {i} câu hỏi", levelStep: "Cấp độ",
    },
    lv: {
      title: "Xác nhận cấp độ", lead: "Ba bước: đề xuất cấp độ, người khác xác nhận, rồi phê duyệt.", step: "Việc cần làm", PROPOSE: "Đề xuất cấp độ", CONFIRM: "Xác nhận đề xuất", APPROVE: "Phê duyệt cấp độ", RETURN: "Trả lại để xem lại",
      PENDING: "chưa đề xuất", IN_REVIEW: "đã đề xuất", REVIEWED: "đã xác nhận", APPROVED: "đã phê duyệt", NEEDS_REVISION: "cần xem lại", REJECTED: "bị từ chối",
    },
    cl: {
      tab: "Tuyên bố và minh chứng", title: "Tuyên bố năng lực và yêu cầu minh chứng", lead: "Từ chuẩn đầu ra, nêu điều AIVAC sẽ khẳng định về thí sinh và loại minh chứng cần có để khẳng định điều đó.", empty: "Chưa có tuyên bố nào. Mở trang Chuẩn đầu ra và bấm Thêm tuyên bố.",
      add: "Thêm tuyên bố", type: "Loại tuyên bố", statement: "Nội dung tuyên bố", hint: "Ví dụ: Thí sinh kiểm chứng được câu trả lời của AI bằng nguồn độc lập.", addEvidence: "Thêm yêu cầu minh chứng", family: "Họ bằng chứng", requirement: "Minh chứng cần có", count: "Số lượng tối thiểu", quality: "Mức chất lượng tối thiểu",
      min: "ít nhất {n}", mandatory: "bắt buộc", verify: "phải kiểm chứng tác giả", defence: "Yêu cầu bảo vệ trực tiếp", def: { NONE: "Không cần", SELECTIVE: "Chọn mẫu", MANDATORY: "Bắt buộc" },
    },
    cat: {
      tab: "Danh mục khung", title: "Khung con, vai trò, ngành và thành phần đánh giá", lead: "Danh mục nền để gắn chuẩn đầu ra, câu hỏi và nhiệm vụ. Danh mục đã dùng thì chuyển sang ngừng dùng, không xóa.",
      stages: "Khung con theo cấp học", roles: "Vai trò", sectors: "Ngành nghề", families: "Họ bằng chứng", subtypes: "Kiểu bằng chứng", components: "Thành phần đánh giá",
      grades: "Lớp", min: "Cấp thấp nhất", max: "Cấp cao nhất", progress: "Mô tả tiến triển", purpose: "Mục đích", evidence: "Yêu cầu bằng chứng", family: "Họ bằng chứng chính", levels: "Áp dụng cho cấp", pops: "Áp dụng cho nhóm", mandatory: "Bắt buộc", used: "Đang dùng ở {n} nơi",
    },
    ver: {
      tab: "Phiên bản", title: "Phiên bản khung", lead: "Mỗi phiên bản chụp lại toàn bộ khung tại một thời điểm. Bản đã phát hành không sửa được. Người tạo và người phát hành phải khác nhau.", new: "Tạo phiên bản mới của khung {f}", create: "Chụp phiên bản", type: "Mức thay đổi", summary: "Tóm tắt thay đổi",
      types: { MAJOR: "Thay đổi lớn", MINOR: "Thay đổi nhỏ", EDITORIAL: "Sửa câu chữ" }, empty: "Khung này chưa có phiên bản nào được chụp.", no: "Phiên bản", people: "Người thực hiện", current: "Đang hiệu lực", old: "Đã phát hành, có bản mới hơn", broken: "Nội dung không khớp mã kiểm tra", from: "Hiệu lực từ {d}",
      compareNow: "So với hiện tại", comparePrev: "So với bản trước", diff: "Khác nhau giữa {a} và {b}: {n} chỗ", now: "hiện tại", same: "Hai bản giống nhau.", where: "Vị trí", added: "chưa có", removed: "đã bỏ", first: "Chỉ hiện {n} chỗ đầu tiên.",
    },
    cr: {
      tab: "Yêu cầu thay đổi", title: "Yêu cầu thay đổi và phân tích ảnh hưởng", lead: "Trước khi sửa khung, kiểm tra xem thay đổi chạm vào bao nhiêu câu hỏi, đề đã niêm phong và bài thi. Người gửi không tự duyệt yêu cầu của mình.",
      impact: "Kiểm tra ảnh hưởng", what: "Loại đối tượng", target: "Mã đối tượng", targetHint: "Ví dụ: D4.2, L3, F2, VT-THEORY-2026-F2 hoặc mã câu hỏi", check: "Kiểm tra", new: "Gửi yêu cầu mới", send: "Gửi yêu cầu", name: "Tên yêu cầu", proposal: "Nội dung đề xuất",
      types: { FRAMEWORK: "Khung", DOMAIN: "Miền", COMPETENCY: "Năng lực", LEVEL: "Cấp độ", OUTCOME: "Chuẩn đầu ra", BLUEPRINT: "Ma trận đề", RUBRIC: "Rubric", ITEM: "Câu hỏi", POLICY: "Quy định" },
      im: { outcomes: "Chuẩn đầu ra", claims: "Tuyên bố", items: "Câu hỏi", tasks: "Nhiệm vụ", blueprints: "Ma trận đề", forms_sealed: "Đề đã niêm phong", sessions: "Bài thi đã dùng", mappings: "Đối sánh", translations: "Bản dịch" },
      st: { DRAFT: "Nháp", SUBMITTED: "Chờ quyết định", APPROVED: "Đã đồng ý, chờ thực hiện", REJECTED: "Không đồng ý", APPLIED: "Đã thực hiện", WITHDRAWN: "Đã rút" },
    },
    rv: {
      tab: "Lịch rà soát", title: "Lịch rà soát định kỳ", lead: "Nội dung phụ thuộc công cụ AI và văn bản pháp luật rà mỗi quý, ma trận đề rà mỗi năm. Việc sắp đến hạn hiện ở trang Tổng quan.", what: "Nội dung cần rà", cadence: "Chu kỳ (tháng)", next: "Hạn kế tiếp", owner: "Người phụ trách", active: "Đang theo dõi", last: "Lần rà gần nhất",
      every: "Mỗi {n} tháng", late: "Quá hạn {n} ngày", left: "Còn {n} ngày", record: "Ghi kết quả rà", result: "Kết quả", NO_CHANGE: "Vẫn dùng được", CHANGE_NEEDED: "Cần sửa", due: "Nội dung cần rà soát", dueLine: "{n} nội dung đến hạn trong 30 ngày tới, trong đó {m} đã quá hạn.",
    },
    ext: {
      tab: "Khung bên ngoài", title: "Khung bên ngoài và đối sánh", lead: "Lưu khung của Bộ GD&ĐT và quốc tế kèm nguồn văn bản. Mỗi khung và mỗi yêu cầu phải được người thứ hai đối chiếu với bản gốc.", name: "Tên khung", version: "Phiên bản", check: "Đối chiếu nguồn", reqs: "Yêu cầu cần đạt",
      counts: "{n} yêu cầu, {v} đã đối chiếu, {m} đã đối sánh", type: "Loại khung", provenance: "Nguồn", jurisdiction: "Nơi áp dụng", authority: "Cơ quan ban hành", source: "Nguồn văn bản", sourceHint: "Số hiệu văn bản hoặc đường dẫn chính thức.", published: "Ngày ban hành", effective: "Ngày hiệu lực",
      resetNote: "Khi lưu, khung trở về trạng thái chờ đối chiếu.", verify: "Xác nhận đã đối chiếu", verifyHint: "Chỉ xác nhận khi bạn đã mở văn bản gốc và nội dung khớp. Người nhập không tự xác nhận.", checkedHow: "Đã đối chiếu với bản nào, trang nào",
      reqTitle: "Yêu cầu cần đạt: {name}", mapping: "Đối sánh", unmapped: "Chưa đối sánh", addReq: "Thêm yêu cầu", import: "Nhập từ Excel", strand: "Mã miền", topic: "Mã thành phần", text: "Nguyên văn yêu cầu", locator: "Vị trí trong văn bản", locatorHint: "Ví dụ: Phụ lục I, trang 4",
      addMap: "Đối sánh với V-THRIVE", editMap: "Sửa đối sánh", reviewMap: "Duyệt đối sánh", relation: "Quan hệ", confidence: "Mức chắc chắn",
      importHint: "Tệp .xlsx, dòng đầu là tiêu đề. Chín cột theo thứ tự: mã miền, tên miền, mã thành phần, tên thành phần, bậc, mã yêu cầu, nguyên văn yêu cầu, vị trí trong văn bản, lớp (có thể để trống).",
      needFile: "Hãy chọn tệp Excel.", tooBig: "Tệp lớn hơn 5 MB.", badFile: "Không đọc được tệp, tệp trống hoặc có hơn 2.000 dòng.", checkFile: "Kiểm tra tệp", commit: "Nhập {n} dòng hợp lệ", checked: "{n} dòng, {v} dòng hợp lệ.", imported: "Đã nhập {n} dòng, bỏ qua {m} dòng lỗi.", row: "Dòng {n}",
      types: { NATIONAL_FRAMEWORK: "Khung quốc gia", INTERNATIONAL_REFERENCE: "Tham chiếu quốc tế", SECTOR_FRAMEWORK: "Khung ngành", ORGANIZATIONAL_FRAMEWORK: "Khung của tổ chức", POLICY_REFERENCE: "Văn bản chính sách" },
      prov: { MOET_OFFICIAL_FRAMEWORK: "Khung chính thức của Bộ GD&ĐT", MOET_POLICY: "Chính sách của Bộ GD&ĐT", VIETNAM_LEGAL_AUTHORITY: "Văn bản pháp luật Việt Nam", INTERNATIONAL_REFERENCE: "Tham chiếu quốc tế", USAII_REFERENCE: "Tài liệu USAII" },
      pub: { DRAFT_REFERENCE: "Bản tham khảo", PROVISIONAL: "Tạm thời", OFFICIAL: "Chính thức", SUPERSEDED: "Đã bị thay thế", RETIRED: "Hết hiệu lực" }, ver: { UNVERIFIED: "Chưa đối chiếu", PENDING_REVIEW: "Chờ đối chiếu", VERIFIED: "Đã đối chiếu" },
      rel: { EQUIVALENT: "Tương đương", CONTAINS: "V-THRIVE bao trùm", PARTIAL: "Khớp một phần", NOT_CORRESPONDING: "Không tương ứng", EXACT: "Trùng khớp", BROADER: "Rộng hơn", NARROWER: "Hẹp hơn", RELATED: "Có liên quan", NO_MATCH: "Không khớp" },
      conf: { HIGH: "chắc chắn cao", MEDIUM: "chắc chắn vừa", LOW: "chắc chắn thấp" }, map: { PROPOSED: "Đề xuất", REVIEWED: "Đã rà", APPROVED: "Đã duyệt", SUPERSEDED: "Đã thay" },
      err: {
        MISSING_REQUIREMENT_CODE: "thiếu mã yêu cầu", DUPLICATE_CODE_IN_FILE: "mã bị trùng trong tệp", MISSING_DOMAIN_CODE: "thiếu mã miền", MISSING_COMPONENT_CODE: "thiếu mã thành phần", MISSING_LEVEL_LABEL: "thiếu bậc", MISSING_REQUIREMENT_TEXT: "thiếu nguyên văn", MISSING_SOURCE_LOCATOR: "thiếu vị trí trong văn bản",
        INVALID_GRADE: "lớp phải từ 1 đến 12", DUPLICATE_CODE_IN_FRAMEWORK: "mã đã có trong khung",
      },
    },
    gl: {
      tab: "Thuật ngữ", title: "Thuật ngữ Việt và Anh", lead: "Thuật ngữ dùng chung cho câu hỏi, bản dịch và tài liệu. Sửa một thuật ngữ đã duyệt thì thuật ngữ trở về bản nháp.", cat: "Nhóm", cats: { concept: "Khái niệm", domain: "Miền năng lực", level: "Cấp độ", label: "Nhãn", legal: "Pháp luật", exam: "Thi và chấm" },
      vi: "Tiếng Việt", en: "Tiếng Anh", defVi: "Giải thích tiếng Việt", defEn: "Giải thích tiếng Anh", approve: "Duyệt thuật ngữ đã chọn", approveHint: "Bạn không chọn được thuật ngữ do chính mình vừa sửa.",
    },
  },
};
export default acadVi;
