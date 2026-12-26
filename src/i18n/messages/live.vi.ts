/** Trong phòng thi, xin hỗ trợ đặc biệt, xem xét liêm chính: thí sinh thấy. */
const liveVi = {
  live: {
    rules: "Quy định của kỳ thi", resources: "Được mang vào và sử dụng", aiTools: "Công cụ AI được dùng", aiNone: "không dùng công cụ AI nào", support: "Hỗ trợ bạn được duyệt",
    supExtra: "thêm {n}% thời gian", supText: "chữ cỡ lớn", supAloud: "đọc câu hỏi thành tiếng", supCaptions: "phụ đề",
    help: "Gọi giám thị", helpWhat: "Bạn cần giúp gì? (không bắt buộc)", helpSend: "Gọi", helpSent: "Đã gọi giám thị. Bạn cứ làm bài tiếp trong lúc chờ.", helpOffline: "Chưa gọi được vì mất mạng. Hãy giơ tay để giám thị tới chỗ bạn.",
    textSize: "Cỡ chữ", smaller: "Chữ nhỏ hơn", larger: "Chữ lớn hơn", light: "Tiết kiệm mạng",
    pausedTitle: "Bài thi đang tạm dừng", pausedText: "Đồng hồ đã dừng, bạn không bị mất giờ. Bài làm vẫn còn nguyên và sẽ mở lại khi giám thị cho tiếp tục. Đừng đóng trang này.",
    msgTitle: "Giám thị nhắn bạn", warnTitle: "Giám thị cảnh cáo", read: "Tôi đã đọc", autoReminder: "Hệ thống ghi nhận nhiều lần bạn rời trang, quay đi hoặc có tiếng nói. Hãy ngồi trước camera và chỉ nhìn vào bài thi.",
    packText: "Nếu mạng không có lại trước khi hết giờ, hãy lưu tệp bài làm rồi báo giám thị. Tệp đã khóa, chỉ hệ thống thi mở được.", packSave: "Lưu tệp bài làm", packDone: "Đã lưu tệp vào máy. Hãy báo giám thị để nạp lên hệ thống.", packFail: "Chưa tạo được tệp trên máy này. Hãy giữ nguyên trang và báo giám thị.",
    readAloud: "Đọc câu này", stopReading: "Dừng đọc", noVoice: "Máy này không có giọng đọc cho ngôn ngữ của câu hỏi. Hãy gọi giám thị.",
    bioConsent: "Tôi đồng ý riêng cho hệ thống phân tích khuôn mặt, hướng nhìn và vật thể qua camera khi thi. Nếu không đồng ý, bạn vẫn được thi; camera chỉ chụp ảnh định kỳ và giám thị kiểm tra bằng mắt.",
    realTitle: "Kiểm tra người thật", realLead: "Bạn sẽ được yêu cầu chớp mắt và quay đầu để xác nhận đây là người thật, không phải ảnh.", realStart: "Bắt đầu kiểm tra", realAgain: "Chưa nhận được động tác. Hãy ngồi gần camera, đủ sáng rồi thử lại.",
    realOk: "Đã xác nhận người thật.", realStaff: "Hệ thống chưa xác nhận được. Bạn vẫn vào thi, giám thị sẽ xem lại ảnh.", step: { blink: "Hãy chớp mắt", left: "Quay đầu sang trái", right: "Quay đầu sang phải" },
    aiOff: "Trợ lý AI không được dùng trong bài thi này hoặc đang tạm dừng.",
    msTitle: "Mốc nộp trong thời gian làm dự án", msLead: "Gửi báo cáo ngắn theo từng mốc. Bản cuối nộp bằng nút Nộp bài.", msDue: "hạn {time}", msDone: "Đã nộp lúc {time}", msLate: "Đã nộp lúc {time}, trễ hạn", msWhat: "Bạn đã làm được gì, còn gì phải làm?", msSend: "Nộp mốc này", msSaved: "Đã nộp.",
    fileBroken: "Tệp {name} bị hỏng nên chưa nhận. Hãy mở lại tệp trên máy, lưu ra bản mới rồi tải lên.", fileHeld: "Tệp {name} đang được giữ lại để cán bộ kiểm tra nên chưa vào bài làm. Bạn nên gửi thêm một bản khác, hoặc gọi giám thị.",
    file: {
      TYPE_MISMATCH: "Nội dung không đúng với loại tệp. Hãy xuất lại đúng định dạng.", MACRO: "Tệp có macro. Hãy lưu lại dạng .docx, .xlsx hoặc .pptx không có macro.", PROGRAM_INSIDE: "Bên trong có tệp chương trình. Hãy bỏ tệp đó ra rồi nén lại.",
      LOCKED: "Tệp có mật khẩu. Hãy bỏ mật khẩu rồi tải lại.", DAMAGED: "", TOO_COMPRESSED: "Tệp nén bung ra quá lớn. Hãy chia nhỏ rồi gửi lại.", ACTIVE_CONTENT: "Tệp PDF có mã chạy hoặc tệp đính kèm bên trong. Hãy in lại ra PDF mới.",
    },
  },
  aid: {
    nav: "Hỗ trợ đặc biệt khi thi", title: "Xin hỗ trợ đặc biệt khi thi", lead: "Dành cho thí sinh khuyết tật, bệnh lý hoặc có nhu cầu riêng. Hãy gửi trước ngày thi để điểm thi kịp chuẩn bị.",
    want: "Bạn cần hỗ trợ gì?", extra: "Thêm thời gian", extraHint: "Phần trăm thời gian thêm", large: "Chữ cỡ lớn", aloud: "Đọc câu hỏi thành tiếng", captions: "Phụ đề hoặc bản chữ cho nội dung có âm thanh", venue: "Sắp xếp tại điểm thi (ghế, lối đi, người hỗ trợ)",
    why: "Lý do", whyHint: "Viết ngắn gọn điều cần cho việc thi. Không cần kể chi tiết bệnh án.", doc: "Giấy xác nhận (nếu có)", docHint: "Ảnh hoặc PDF, dưới 5 MB.",
    consent: "Tôi đồng ý cho AIVAC dùng thông tin sức khỏe trong đơn này chỉ để xét và sắp xếp hỗ trợ khi thi.", send: "Gửi đơn", sent: "Đã gửi đơn. Kết quả sẽ hiện ở trang này.", withdraw: "Rút đơn", withdrawn: "Đã rút đơn.",
    mine: "Đơn của bạn", granted: "Được duyệt", note: "Ghi chú của ban tổ chức", st: { REQUESTED: "Đang chờ xét", APPROVED: "Đã duyệt", REJECTED: "Không được duyệt", WITHDRAWN: "Đã rút", REPLACED: "Đã thay bằng đơn mới" }, needProfile: "Hãy điền họ tên và ngày sinh trong hồ sơ trước khi gửi đơn.",
  },
  cs: {
    title: "Bài thi đang được xem xét", banner: "Ban tổ chức đang xem xét một việc trong bài thi của bạn. Hãy đọc và gửi giải trình.", bannerDone: "Đã có kết luận về việc xem xét bài thi của bạn.", open: "Xem chi tiết",
    lead: "Đây chưa phải là kết luận. Bạn có quyền giải trình trước khi Hội đồng thi quyết định.", exam: "Bài thi", notice: "Nội dung ban tổ chức thông báo", reply: "Giải trình của bạn", replyPh: "Kể lại sự việc theo cách của bạn", send: "Gửi giải trình", sent: "Đã gửi giải trình.",
    decision: "Kết luận của Hội đồng thi", upheld: "Xác nhận có vi phạm", dismissed: "Không vi phạm", appeal: "Bạn có thể khiếu nại đến hết ngày {date}.", none: "Bạn không có bài thi nào đang được xem xét.",
  },
};
export default liveVi;
