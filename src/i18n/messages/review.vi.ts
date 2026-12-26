/** Chấm thi, quyết định, chứng chỉ, phúc khảo. `cx` là phần thí sinh thấy, `wk` là phần cán bộ. */
const reviewVi = {
  cx: {
    ap: {
      title: "Phúc khảo và khiếu nại", link: "Phúc khảo kết quả", lead: "Bạn có {n} ngày kể từ khi có kết quả để xin phúc khảo. Người xem lại không phải là người đã chấm hoặc ký bài của bạn.",
      can: "Kết quả còn hạn phúc khảo", none: "Hiện không có kết quả nào còn hạn phúc khảo.", until: "Hạn nộp đơn: {d}", open: "Đang có đơn chờ xử lý", used: "Kết quả này đã được phúc khảo",
      write: "Xin phúc khảo", reason: "Nêu rõ phần nào bạn cho là chưa đúng và vì sao (ít nhất {n} ký tự)", send: "Nộp đơn", sent: "Đã nhận đơn. Bạn theo dõi kết quả xử lý ngay tại trang này.",
      mine: "Đơn của tôi", THEORY: "Lý thuyết", PRACTICAL: "Thực hành", withdraw: "Rút đơn", withdrawAsk: "Rút đơn phúc khảo này?",
      st: { SUBMITTED: "Đã nộp", RECEIVED: "Đã tiếp nhận", UNDER_REVIEW: "Đang xem xét", DECIDED: "Đã có kết luận", WITHDRAWN: "Đã rút", EXPIRED: "Hết hạn" },
      out: { UPHELD_ORIGINAL: "Giữ nguyên kết quả", OVERTURNED: "Chấp nhận, kết quả được xem xét lại", PARTIALLY_OVERTURNED: "Chấp nhận một phần", REJECTED: "Không chấp nhận đơn" },
      cases: "Thông báo của ban tổ chức về bài thi", reply: "Phản hồi của bạn", replyHint: "Bạn có 3 ngày để trình bày. Mỗi thông báo trả lời được một lần.", replySend: "Gửi phản hồi", replied: "Đã gửi phản hồi.", yourReply: "Bạn đã phản hồi", decision: "Kết luận",
      ist: { open: "Đang xem xét", reviewing: "Đang xem xét", upheld: "Kết luận có vi phạm", dismissed: "Không có vi phạm" }, appealCase: "Khiếu nại kết luận này",
      voided: "Bài thi đã hủy",
    },
  },
  wk: {
    badField: "Còn ô chưa điền hoặc điền chưa đúng.",
    yes: "Có", no: "Không", none: "Chưa có mục nào.", back: "← Quay lại", open: "Mở", save: "Lưu", by: "{name}, {at}", details: "Chi tiết",
    nav: { ap: "Phúc khảo", an: "Bất thường kỳ thi" },
    e: {
      RATER_AUTH_EXPIRED: "Giám khảo này đã hết hạn được phép chấm.", RATER_WRONG_GROUP: "Giám khảo này không được phân chấm nhóm hoặc bậc của bài.", RATER_NOT_CALIBRATED: "Giám khảo này chưa đạt hiệu chuẩn hoặc hiệu chuẩn đã hết hạn.", CANNOT_AUTHORISE_SELF: "Bạn không tự cấp quyền chấm cho chính mình được.",
      SAMPLE_NOT_APPROVED: "Có bài mẫu chưa được duyệt.", OWN_SAMPLE: "Bạn đã soạn hoặc duyệt bài mẫu này nên không dùng nó để hiệu chuẩn cho bạn được.", MISSING_CRITERION: "Hãy chọn bậc cho mọi tiêu chí.", ALREADY_SCORED: "Bài này đã được chấm.", NOT_A_RATER: "Tài khoản của bạn chưa có trong danh sách giám khảo.", RUBRIC_IN_USE: "Bảng chấm này đã được dùng nên lời văn đã khóa.",
      AI_MARKING_OFF: "Gợi ý của AI đang tắt, hoặc bạn chưa lưu điểm bài này.", BAD_PARAM: "Còn ô chưa điền hoặc điền chưa đúng.",
      REASON_TOO_SHORT: "Nội dung còn quá ngắn, hãy viết rõ hơn.", NOT_FOUND: "Không tìm thấy hồ sơ này.", APPEAL_WINDOW_CLOSED: "Đã quá hạn nộp đơn.", APPEAL_ALREADY_OPEN: "Đã có đơn đang xử lý cho mục này.", APPEAL_USED: "Kết quả này đã được phúc khảo một lần.",
      APPEAL_CLOSED: "Đơn này đã kết thúc.", REPLY_CLOSED: "Bạn đã phản hồi, hoặc vụ việc đã có kết luận.", RECEIVE_FIRST: "Hãy tiếp nhận đơn để đóng băng bằng chứng trước.", REVIEWER_NOT_INDEPENDENT: "Người này đã chấm hoặc ký bài, hoặc không có vai trò phù hợp.",
      INDEPENDENCE_REQUIRED: "Hãy xác nhận bạn không có lợi ích liên quan tới bài này.", ALREADY_PROPOSED: "Hội đồng đã đề xuất kết luận nên không sửa ý kiến được nữa.", OPINION_REQUIRED: "Cần có ý kiến của người xem xét độc lập trước.",
      RESCORE_NO_CHANGE: "Chấm lại theo đáp án hiện tại không làm điểm thay đổi. Nếu câu hỏi sai, hãy sửa đáp án trong ngân hàng trước.", EVIDENCE_FROZEN: "Bài đang phúc khảo nên bằng chứng được giữ nguyên, chưa sửa được.",
      NOTIFY_FIRST: "Phải thông báo cho thí sinh trước.", REPLY_WINDOW_OPEN: "Thí sinh còn trong hạn 3 ngày để phản hồi.", CANNOT_SIGN_OWN_RESULT: "Bạn không được quyết định về bài của chính mình.", NOT_DECIDED: "Bài này chưa có kết luận.",
    },
    ap: {
      title: "Phúc khảo", lead: "Tiếp nhận đơn, giao người độc lập xem lại, rồi hai thành viên Hội đồng kết luận. Từ lúc tiếp nhận đến khi kết luận, bài làm và điểm được khóa.",
      window: "Hạn nộp đơn (ngày)", min: "Lý do tối thiểu (ký tự)", settings: "Quy định nộp đơn", candidate: "Thí sinh", exam: "Bài thi", sent: "Ngày nộp", reviewer: "Người xem lại",
      receive: "Tiếp nhận và khóa bằng chứng", received: "Đã khóa bằng chứng lúc {at}", hash: "Mã kiểm tra", hashBad: "Bản lưu đã bị thay đổi so với lúc khóa. Không được kết luận, hãy báo quản trị kỹ thuật.",
      reason: "Lý do thí sinh nêu", evidence: "Bằng chứng đã khóa", score: "Điểm", rater: "Lượt chấm {n}", rescore: "Chấm lại theo đáp án hiện tại: {a}/{t} (đang ghi {b})", answers: "{n} câu trả lời", files: "{n} tệp",
      assign: "Giao người xem lại", assignHint: "Danh sách đã loại người từng chấm hoặc ký bài này.", pick: "Chọn người",
      opinion: "Ý kiến của người xem lại", opinionHint: "Nhận xét về điểm và cách chấm (ít nhất 20 ký tự)", independent: "Tôi không chấm, không ký bài này và không có lợi ích liên quan.", saveOpinion: "Gửi ý kiến",
      rec: { UPHOLD: "Giữ nguyên", OVERTURN: "Nên xem xét lại kết quả", REJECT: "Đơn không có căn cứ" },
      propose: "Đề xuất kết luận", notes: "Nội dung kết luận, thí sinh sẽ đọc được (ít nhất 20 ký tự)", proposed: "Đề xuất chờ người thứ hai", overturnTheory: "Chấp nhận: điểm lý thuyết được tính lại theo đáp án hiện tại.", overturnPractical: "Chấp nhận: hồ sơ mở lại, chứng chỉ (nếu có) bị thu hồi, rồi giao giám khảo thứ ba hoặc trả chấm lại.", overturnCase: "Chấp nhận: hủy kết luận vi phạm và khôi phục bài thi.",
      history: "Nhật ký xử lý", change: { REOPENED: "Hồ sơ đã mở lại để chấm và ký lại.", RESCORED: "Điểm lý thuyết đã được tính lại.", INCIDENT_CLEARED: "Đã hủy kết luận vi phạm." }, only: "Chỉ thành viên Hội đồng đề xuất và ký kết luận.",
      ev: { SUBMITTED: "Nộp đơn", RECEIVED: "Tiếp nhận, khóa bằng chứng", REVIEWER_ASSIGNED: "Giao người xem lại", OPINION: "Gửi ý kiến", PROPOSED: "Đề xuất kết luận", PROPOSAL_DECLINED: "Đề xuất bị rút hoặc từ chối", DECIDED: "Kết luận", WITHDRAWN: "Rút đơn" },
    },
    an: {
      title: "Bất thường kỳ thi", lead: "Xử lý nghi vấn của một bài thi hoặc sự cố của cả ca thi. Thí sinh luôn được báo và có 3 ngày phản hồi trước khi kết luận vi phạm. Hủy kết quả cần hai thành viên Hội đồng.",
      cases: "Vụ việc theo bài thi", search: "Tìm theo tên hoặc mã bài thi", openCase: "Mở vụ việc", what: "Mô tả điều đã xảy ra (ít nhất 20 ký tự)", type: "Loại", severity: "Mức độ", sev: { low: "Nhẹ", medium: "Vừa", high: "Nặng" },
      types: { IDENTITY_DOUBT: "Nghi sai người thi", EXTERNAL_HELP: "Có người trợ giúp", ITEM_LEAK: "Lộ đề", DEVICE_VIOLATION: "Vi phạm thiết bị", ANSWER_SIMILARITY: "Bài giống nhau bất thường", TIMING_ANOMALY: "Thời gian làm bài bất thường", TECHNICAL_FAULT: "Lỗi kỹ thuật", OTHER: "Khác" },
      evidence: "Minh chứng", addEvidence: "Thêm minh chứng", notify: "Báo thí sinh", notifyHint: "Nội dung gửi thí sinh, hiện trong trang Phúc khảo của họ", notified: "Đã báo lúc {at}", reply: "Thí sinh phản hồi", noReply: "Thí sinh chưa phản hồi.",
      propose: "Đề xuất kết luận", upheld: "Có vi phạm", dismissed: "Không có vi phạm", void: "Hủy kết quả bài thi này (chứng chỉ nếu có cũng bị thu hồi)", decision: "Nội dung kết luận, thí sinh sẽ đọc được (ít nhất 20 ký tự)", voided: "Bài đã hủy",
      slots: "Sự cố cả ca thi", date: "Ngày thi", show: "Xem ca thi", noSlot: "Ngày này không có ca nào có thí sinh.", affected: "{n} thí sinh, {m} bài thi bị ảnh hưởng", report: "Báo sự cố ca này", act: { NOTE: "Chỉ ghi nhận sự cố", VOID: "Hủy toàn bộ kết quả của ca" },
      log: "Sự cố đã báo", list: "Danh sách bị ảnh hưởng", pending: "Chờ Hội đồng xác nhận", CONFIRMED: "Đã xác nhận", REJECTED: "Không chấp nhận", rebook: "Sau khi hủy, dùng trang Đăng ký thi để chuyển thí sinh sang ca khác, chọn lý do thuộc về AIVAC.",
    },
  },
};
export default reviewVi;
