/** Lịch ca thi, hồ sơ đăng ký, chấm nháp, trả bài, chứng chỉ, nhiệm vụ thực hành, xem trước đề, nhật ký. */
const deskVi = {
  desk: {
    noCamera: "Không mở được camera. Hãy cho phép trình duyệt dùng camera và đóng ứng dụng khác đang dùng camera, rồi thử lại.",
    save: "Lưu", saving: "Đang lưu…", saved: "Đã lưu.", close: "Đóng", cancel: "Thôi", search: "Tìm", reason: "Lý do", working: "Đang xử lý…", more: "Xem thêm", all: "Tất cả", prevPage: "Trang trước", nextPage: "Trang sau", pageOf: "Trang {n}/{m}", noRight: "Bạn chỉ xem, không sửa được ở trang này.",
    e: {
      CANNOT_SIGN_MARKED_PAPER: "Bạn đã chấm bài này nên không ký kết quả của bài. Hãy nhờ thành viên Hội đồng khác ký.",
      GENERIC: "Chưa thực hiện được. Mã lỗi: {msg}", NOT_AUTHORIZED: "Tài khoản của bạn không có quyền làm việc này.", NO_ROLE: "Tài khoản của bạn không có quyền làm việc này.", BAD_RANGE: "Khoảng ngày chưa đúng.",
      MISSING_REQUIRED_FIELDS: "Còn ô bắt buộc chưa điền.", INVALID_TIME_RANGE: "Giờ chưa đúng: giờ kết thúc phải sau giờ bắt đầu, giờ làm thủ tục không muộn hơn giờ bắt đầu.", INVALID_CAPACITY: "Số chỗ phải từ 1 đến 2.000.",
      SESSION_IN_PAST: "Ca thi này đã qua.", SESSION_NOT_FOUND: "Không tìm thấy ca thi.", CENTER_NOT_FOUND: "Điểm thi không còn hoạt động.", ROOM_NOT_FOUND: "Phòng thi không thuộc điểm này.", CAPACITY_EXCEEDS_ROOM: "Số chỗ lớn hơn sức chứa của phòng.",
      DAY_CLOSED: "Điểm thi nghỉ ngày này. Hãy mở lại ngày trước khi thêm ca.", SLOT_EXISTS: "Đã có ca thi cùng ngày, giờ và phòng.", SLOT_HAS_CANDIDATES: "Ca này đã có thí sinh nên không đổi được ngày, giờ, điểm thi. Hãy chuyển thí sinh sang ca khác.", CAPACITY_BELOW_BOOKED: "Số chỗ ít hơn số thí sinh đã đăng ký.",
      REASON_REQUIRED: "Hãy ghi rõ lý do.", BOOKING_NOT_FOUND: "Không tìm thấy đơn đăng ký.", BOOKING_NOT_ACTIVE: "Đơn này đã hủy hoặc hết hạn giữ chỗ.", ALREADY_CHECKED_IN: "Thí sinh đã làm thủ tục vào thi nên không đổi hoặc hủy được.", SAME_SESSION: "Đây chính là ca thí sinh đang đăng ký.",
      MOVE_LIMIT: "Thí sinh đã đổi lịch một lần theo quy định. Chỉ đổi tiếp khi lý do thuộc về AIVAC.", PROGRAM_MISMATCH: "Ca này dành cho chương trình khác.", SESSION_FULL: "Ca này đã hết chỗ.", DUPLICATE_BOOKING: "Thí sinh đã có đơn khác trùng ngày giờ này.",
      PARTNER_BATCH_REFUND: "Đơn này do đơn vị đăng ký theo đợt và đã trả tiền chung. Phần hoàn tiền phải làm với đơn vị.", NOT_REFUNDABLE: "Đơn này không còn khoản phải hoàn.", REFERENCE_REQUIRED: "Hãy nhập mã giao dịch chuyển khoản.",
      NOT_ASSIGNED: "Bài này không còn được giao cho bạn.", ALREADY_DECIDED: "Kết quả này đã đủ hai chữ ký. Hãy dùng Mở lại hồ sơ.", NOT_MARKED_YET: "Lượt này chưa chấm xong.", THIRD_RATER_DECIDES: "Bài đã có giám khảo thứ ba, hãy trả lại lượt chấm số 3.",
      REQUEST_OPEN: "Đang có một yêu cầu khác chờ xác nhận cho mục này.", SECOND_PERSON_REQUIRED: "Người thứ hai phải là thành viên Hội đồng khác.", REQUEST_CLOSED: "Yêu cầu này đã được xử lý.", WRONG_STATUS: "Chứng chỉ không ở trạng thái phù hợp.", NOTHING_TO_CORRECT: "Chưa có thông tin nào để sửa.", BAD_YEAR: "Năm sinh chưa đúng.",
      BAD_CRITERIA: "Bảng chấm cần 2 đến 12 tiêu chí. Mỗi tiêu chí có tên, một mức 0 điểm, ít nhất một mức có điểm, các mức không trùng điểm và đều có mô tả.", RUBRIC_TOTAL_MISMATCH: "Tổng điểm bảng chấm phải bằng {msg}.", BAD_COMPONENT: "Hãy chọn đúng loại nhiệm vụ của cấp này.",
      TASK_IN_USE: "Đã có thí sinh làm nhiệm vụ này nên nội dung được giữ nguyên. Hãy tạo bản sao để sửa.", TASK_LOCKED: "Nhiệm vụ đã gửi duyệt. Người duyệt trả lại thì mới sửa được.", TASK_NOT_FOUND: "Không tìm thấy nhiệm vụ.", SELF_APPROVAL_NOT_ALLOWED: "Người soạn không được tự duyệt nhiệm vụ của mình.", ROLE_NOT_ALLOWED: "Bước này cần vai trò khác.",
      FORM_NOT_FOUND: "Không tìm thấy đề thi.",
    },
  },
  sch: {
    nav: "Lịch ca thi", title: "Lịch ca thi", lead: "Bấm vào một ca để sửa, bấm dấu cộng để thêm ca. Ca đã có thí sinh chỉ sửa được số chỗ, phòng và trạng thái mở đăng ký.",
    prev: "Tháng trước", next: "Tháng sau", today: "Tháng này", add: "Thêm ca ngày {date}", new: "Thêm ca thi", edit: "Sửa ca thi", date: "Ngày thi", start: "Bắt đầu", end: "Kết thúc", checkin: "Làm thủ tục", capacity: "Số chỗ", room: "Phòng", noRoom: "Chưa chọn phòng", name: "Tên ca", open: "Mở đăng ký",
    booked: "{n} thí sinh đã đăng ký", people: "Xem thí sinh", deadline: "Hạn đăng ký: {at}", closed: "Nghỉ", closeDay: "Đóng cả ngày này", openDay: "Mở lại ngày này", closeReason: "Lý do nghỉ (ví dụ: nghỉ lễ)", closeWarn: "Ngày này còn {n} thí sinh. Đóng ngày chỉ dừng nhận đăng ký mới, thí sinh đã đăng ký cần được chuyển ca.",
    legendOpen: "Đang mở", legendFull: "Hết chỗ", legendClosed: "Đã đóng", none: "Không có ca",
    shifts: "Giờ ca thi hằng ngày", shiftsLead: "Hệ thống tự tạo ca theo khung giờ này. Khi lưu, các ca sắp tới chưa có thí sinh sẽ đổi theo.", active: "Đang dùng", proposed: "Giờ dự kiến, chưa chốt",
  },
  reg: {
    nav: "Hồ sơ đăng ký", title: "Hồ sơ đăng ký thi", lead: "Tìm theo mã thí sinh, mã đăng ký, họ tên, email hoặc điện thoại (ít nhất 3 ký tự).", ph: "Ví dụ: TS-2026-000014 hoặc Nguyễn Văn", empty: "Không tìm thấy hồ sơ nào.", slotFilter: "Đang xem thí sinh của một ca thi.", clear: "Bỏ lọc", limit: "Chỉ hiện 200 hồ sơ đầu tiên. Hãy tìm cụ thể hơn.",
    hold: { HELD: "Đang giữ chỗ", CONFIRMED: "Đã xác nhận", EXPIRED: "Hết hạn giữ chỗ", RELEASED: "Đã hủy" }, pay: { UNPAID: "Chưa trả tiền", REPORTED: "Đã báo chuyển khoản", PAID: "Đã trả tiền", REFUNDED: "Đã hoàn tiền" },
    checkedIn: "Đã vào thi", history: "Lịch sử ({n})", move: "Đổi lịch", moveTitle: "Chuyển sang ca khác", cancelBk: "Hủy đăng ký", pickSlot: "Chọn ca mới", loading: "Đang tải ca thi…", noSlots: "Không có ca nào còn chỗ trong 60 ngày tới.", byAivac: "Lý do thuộc về AIVAC (không thu phí, không tính lượt đổi)",
    left: "còn {n} chỗ", days: "Còn {n} ngày làm việc trước ngày thi.", feeFree: "Đổi lịch miễn phí.", feePay: "Phí đổi lịch {fee}. Hãy thu phí trước khi đổi.", moveOnce: "Mỗi đơn chỉ được đổi một lần.", moved: "Đã đổi lịch.", movedMail: "Đã đổi lịch và gửi thư báo ca mới tới {email}.", noMail: "Đã lưu, nhưng thư báo chưa gửi được ({msg}). Hãy gọi điện báo thí sinh.",
    refund: "Hoàn {pct}% lệ phí theo quy định.", refundNone: "Không hoàn lệ phí theo quy định (còn dưới 7 ngày làm việc).", unpaidCancel: "Đơn chưa trả tiền nên không có khoản hoàn.", cancelOk: "Đã hủy đăng ký.", cancelMail: "Đã hủy và gửi thư báo tới {email}.", confirmCancel: "Hủy đăng ký", refundDue: "Phải hoàn {fee}",
  },
  rf: { title: "Khoản phải hoàn", lead: "Đơn đã hủy và được hoàn lệ phí theo quy định. Chuyển khoản xong, nhập mã giao dịch để đóng khoản này.", none: "Không có khoản nào cần hoàn.", amount: "Hoàn {fee} ({pct}%)", payer: "Người đã chuyển: {name}", ref: "Mã giao dịch hoàn tiền", done: "Đã hoàn tiền", ok: "Đã ghi nhận hoàn {fee}." },
  mk: {
    draftSaved: "Đã lưu nháp lúc {at}", draftSaving: "Đang lưu nháp…", draftFail: "Chưa lưu được nháp. Hãy kiểm tra mạng, đừng đóng trang.", draftNote: "Điểm nháp chỉ mình bạn thấy cho đến khi bạn bấm lưu điểm.", hasDraft: "Có nháp", returned: "Bị trả lại", returnedTitle: "Bài được trả lại để chấm lại", done: "Bạn đã chấm bài này. Điểm dưới đây chỉ để xem.",
    confirm: "Sau khi lưu, bạn không tự sửa được điểm này. Lưu điểm chính thức?", st: { ASSIGNED: "Chờ chấm", IN_PROGRESS: "Đang chấm", COMPLETED: "Đã chấm" }, open: "Cần chấm ({n})", finished: "Đã chấm ({n})", view: "Xem lại",
  },
  bd: {
    tab: { READY: "Chờ ký ({n})", WAITING: "Đang chấm ({n})", DECIDED: "Đã quyết định ({n})" }, search: "Tìm theo tên, mã bài, nhóm, cấp", empty: "Không có bài nào ở mục này.",
    ret: "Trả bài chấm lại", retTitle: "Trả bài cho giám khảo", retPick: "Lượt chấm cần chấm lại", retPass: "{part}, giám khảo {p}", retFr: "Phần tự luận", retWhy: "Lý do trả lại (giám khảo sẽ đọc được, ít nhất 10 ký tự)", retOk: "Đã trả bài. Chữ ký cũ của bài này không còn hiệu lực.",
    reopen: "Mở lại hồ sơ", reopenWhy: "Lý do mở lại (ít nhất 10 ký tự). Khi người thứ hai đồng ý, chứng chỉ đã cấp cho kết quả này sẽ bị thu hồi và phải ký lại.", sent: "Đã gửi yêu cầu. Một thành viên Hội đồng khác cần xác nhận ở trang Chứng chỉ.",
    nav: "Chứng chỉ", title: "Chứng chỉ và yêu cầu của Hội đồng", lead: "Đính chính, tạm dừng, khôi phục, thu hồi chứng chỉ hoặc mở lại hồ sơ đều cần hai thành viên Hội đồng: một người yêu cầu, một người khác xác nhận.",
    pending: "Yêu cầu chờ xác nhận", past: "Yêu cầu đã xử lý", noPending: "Không có yêu cầu nào đang chờ.", by: "{name} yêu cầu lúc {at}", accept: "Xác nhận", reject: "Không đồng ý", withdraw: "Rút yêu cầu", mine: "Bạn gửi yêu cầu này, cần người khác xác nhận.", confirmed: "Đã xác nhận bởi {name}", rejected: "Không được duyệt ({name})",
    act: { REOPEN: "Mở lại hồ sơ", REVOKE: "Thu hồi", SUSPEND: "Tạm dừng", REINSTATE: "Khôi phục", CORRECT: "Đính chính" }, st: { active: "Có hiệu lực", suspended: "Tạm dừng", revoked: "Đã thu hồi", expired: "Hết hạn" },
    list: "Danh sách chứng chỉ", code: "Mã", holder: "Người được cấp", noCred: "Chưa có chứng chỉ nào.", find: "Tìm theo mã hoặc họ tên", newName: "Họ tên đúng", newYear: "Năm sinh đúng", why: "Lý do (ít nhất 10 ký tự)", send: "Gửi yêu cầu", verify: "Trang tra cứu", pilot: "thử nghiệm",
  },
  tk: {
    nav: "Nhiệm vụ thực hành", title: "Nhiệm vụ thực hành và bảng chấm", lead: "Mỗi nhóm và cấp chỉ mở thi thực hành khi đủ số nhiệm vụ. Nhiệm vụ nháp dùng được cho thi thử. Thi chính thức cần nhiệm vụ đã duyệt.",
    need: "Còn thiếu gì", needCell: "{have}/{need}", needHint: "Số nhiệm vụ đã có / số cần. Bấm vào ô để soạn.", new: "Soạn nhiệm vụ mới", list: "Danh sách nhiệm vụ", used: "đã có người thi", practice: "luyện tập", criteria: "{n} tiêu chí", filter: "Lọc theo nhóm",
    st: { DRAFT: "Nháp", SME_REVIEW: "Chờ thẩm định chuyên môn", PSYCHOMETRIC_REVIEW: "Chờ thẩm định đo lường", SECURITY_CLASSIFICATION: "Chờ phân loại bảo mật", APPROVAL_RELEASE: "Chờ Hội đồng duyệt", ACTIVE: "Đang dùng", REVISION: "Cần sửa", RETIRED: "Ngừng dùng", SUPERSEDED: "Đã thay thế", QUARANTINED: "Tạm khóa", MONITORING: "Theo dõi" },
    level: "Cấp", comp: "Loại nhiệm vụ", pops: "Nhóm đối tượng", doms: "Miền năng lực", titleVi: "Tên nhiệm vụ (tiếng Việt)", titleEn: "Tên nhiệm vụ (tiếng Anh)", scVi: "Tình huống và yêu cầu (tiếng Việt)", scEn: "Tình huống và yêu cầu (tiếng Anh)", out: "Thí sinh phải nộp gì", tools: "Công cụ AI được dùng (mỗi dòng một công cụ)", ban: "Điều không được làm", ref: "Đáp án tham khảo cho giám khảo (thí sinh không thấy)", time: "Thời gian gợi ý",
    rubric: "Bảng chấm", total: "Tổng {n}/{m} điểm", crit: "Tiêu chí {n}", critName: "Tiêu chí này chấm điều gì", isCrit: "Bắt buộc đạt", addCrit: "Thêm tiêu chí", addStep: "Thêm mức điểm", del: "Xóa", score: "Điểm", desc: "Mô tả mức điểm", copy: "Tạo bản sao để sửa", copied: "Bản sao, chưa lưu", saveDraft: "Lưu nháp", okSaved: "Đã lưu {code}, bản {v}.", back: "Danh sách nhiệm vụ", next: "Chuyển bước", nextNote: "Khi gửi duyệt, nhiệm vụ tạm không dùng cho thi thử cho đến khi được duyệt xong.", needRole: "Bước tiếp theo do vai trò {role} thực hiện.", moveNote: "Ghi chú (không bắt buộc)",
    comps: { AI_ASSISTED_TASK: "Nhiệm vụ có AI hỗ trợ", GUIDED_AI_TASK: "Nhiệm vụ AI có hướng dẫn", GUIDED_AI_WORKFLOW: "Quy trình AI có hướng dẫn", SUPERVISED_PRACTICAL_TASK: "Nhiệm vụ thực hành có giám sát", ADVANCED_GUIDED_WORKFLOW: "Quy trình nâng cao có hướng dẫn", POC_PROJECT_DEFENSE: "Dự án thử nghiệm và bảo vệ", STRATEGY_PROJECT_DEFENSE: "Dự án chiến lược và bảo vệ" },
  },
  fp: { view: "Xem đề", title: "Xem trước đề {code}", back: "Danh sách đề thi", meta: "{n}/{total} câu · {m} phút", note: "Đề kèm đáp án là tài liệu mật. Mỗi lần mở trang này đều được ghi vào nhật ký.", showKey: "Hiện đáp án", hideKey: "Ẩn đáp án", dom: "Phân bố theo miền", lev: "Phân bố theo cấp", approvals: "Người đã duyệt", empty: "Đề chưa có câu nào.", noText: "(thiếu nội dung tiếng này)", approved: "Đồng ý", rejected: "Trả lại" },
  lg: {
    nav: "Nhật ký", title: "Nhật ký hệ thống", lead: "Ai đã làm gì và lúc nào. Trang này chỉ để xem, không sửa hay xóa được.", from: "Từ ngày", to: "Đến ngày", area: "Loại việc", q: "Tìm theo người, mã, nội dung", when: "Thời gian", who: "Người thực hiện", what: "Việc", obj: "Đối tượng", note: "Chi tiết", sys: "Hệ thống", empty: "Không có việc nào trong khoảng này.", older: "Xem các việc cũ hơn",
    areas: { SYSTEM: "Đề thi, chấm và quản trị", BOOKING: "Đăng ký và thanh toán", ROLE: "Phân quyền", CREDENTIAL: "Chứng chỉ", ITEM: "Câu hỏi", DOCUMENT: "Giấy tờ thí sinh" },
  },
};
export default deskVi;
