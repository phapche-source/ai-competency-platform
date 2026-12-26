/** Kỳ thi, vào thi, giám sát: gate = thí sinh thấy; xo = chỉ cán bộ. */
const roomVi = {
  gate: {
    officialTitle: "Kỳ thi chính thức của bạn", officialLead: "Bài thi tính kết quả chính thức. Bạn cần đóng phí và check-in với cán bộ tại điểm thi trước khi vào.",
    ready: "Đủ điều kiện vào thi", notYet: "Chưa vào thi được", startOfficial: "Vào thi chính thức", continueOfficial: "Tiếp tục bài thi chính thức", ticket: "Xem phiếu dự thi",
    agree: "Tôi đã đọc và cam kết tuân thủ quy chế thi.",
    trialTitle: "Thi thử", trialLead: "Làm quen với bài thi trên đề thử nghiệm. Kết quả thi thử không dùng để cấp chứng chỉ.",
    trialNone: "Hiện không có đợt thi thử nào đang mở.", register: "Đăng ký thi chính thức", round: "Đợt thi thử", accessCode: "Mã vào đợt thi", accessCodeHint: "Đơn vị tổ chức gửi mã này cho bạn.", closes: "đóng lúc {time}",
    guardianTitle: "Người giám hộ", guardianLead: "Bạn chưa đủ 18 tuổi. Cha mẹ hoặc người giám hộ điền và đồng ý trước khi bạn vào thi, vì bài thi có camera và lưu ảnh.",
    pbTitle: "Lịch thi thực hành", pbLead: "Bạn đã đủ điểm lý thuyết để thi thực hành. Chọn ngày và điểm thi. Lệ phí đã gồm phần thực hành.", pbYours: "Bạn đã đặt lịch thực hành", pbPick: "Chọn ca thi thực hành", pbBook: "Đặt lịch", pbMove: "Đổi sang ca khác", pbCancel: "Hủy lịch này", pbCancelAsk: "Hủy lịch thực hành này?",
    pbNone: "Hiện chưa có ca nào còn chỗ. Hãy quay lại sau.", pbSeat: "Ghế số {n}", pbLeft: "còn {n} chỗ", pbSaved: "Đã lưu lịch thực hành.", pbSameDay: "Nếu điểm thi còn mở, bạn cũng có thể thi thực hành ngay trong ngày thi lý thuyết.",
    startTrial: "Bắt đầu thi thử", officialMode: "Thi chính thức",
  },
  xo: {
    trNav: "Đợt thi thử", trTitle: "Đợt thi thử", trLead: "Mở, đóng và giới hạn các đợt thi thử. Bài thi thử dùng đề thử nghiệm và không cấp chứng chỉ. Thi chính thức luôn cần đơn đã đóng phí và check-in tại bàn.",
    trNew: "Tạo đợt thi thử", trCode: "Mã đợt", trCodeHint: "Chữ không dấu, số và gạch ngang. Ví dụ: TRUONG-A-01-2027", trName: "Tên đợt", trPops: "Nhóm được thi", trOpens: "Mở từ (giờ Việt Nam)", trCloses: "Đóng lúc (giờ Việt Nam)",
    trAccess: "Mã vào đợt", trAccessHint: "Để trống thì ai có tài khoản cũng vào được.", trMax: "Số lần thi tối đa mỗi nhóm", trMaxHint: "Để trống là không giới hạn.",
    trProfile: "Bắt buộc có họ tên và ngày sinh trong hồ sơ", trGuardian: "Thí sinh dưới 18 tuổi", trAsk: "Hỏi người giám hộ khi vào thi", trCollected: "Đơn vị đã thu phiếu đồng ý giấy", trActive: "Đang mở",
    trOn: "Đang mở", trOff: "Đã tắt", trCount: "{n} bài, {s} đã nộp", trSave: "Lưu đợt thi thử", trCreate: "Tạo đợt", trAnyone: "Không cần mã", trNeedCode: "Có mã vào",
  },
};
export default roomVi;
