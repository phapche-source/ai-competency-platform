/** Chấm thi: giám khảo, bảng chấm, hiệu chuẩn. */
const markingVi = {
  mr: {
    nav: "Bảng chấm và bài mẫu", files: "Hồ sơ giám khảo và hiệu chuẩn", mine: "Hiệu chuẩn và xung đột lợi ích",
    fileNote: "Tệp mở ngay trong trang. Mỗi lần mở đều được ghi vào nhật ký. Không chụp, không chia sẻ bài của thí sinh.",
    gateTitle: "Trước khi mở bài", gate: "Tôi không có quan hệ gia đình, công việc, lợi ích với thí sinh nào mà tôi có thể nhận ra từ bài này. Nếu nhận ra người làm bài, tôi sẽ trả bài ngay.", gateOk: "Xác nhận và mở bài",
    recuse: "Tôi có xung đột lợi ích, trả bài này", recuseHint: "Chọn quan hệ và nói rõ lý do (ít nhất 10 ký tự). Các bài khác của cùng thí sinh cũng được chuyển cho người khác.", recused: "Đã trả bài. Hệ thống đã chuyển bài cho giám khảo khác nếu có người phù hợp.",
    ct: { SAME_ORG: "Cùng cơ quan hoặc trường", RELATIVE: "Người thân", FINANCIAL: "Lợi ích tài chính", PRIOR_RELATIONSHIP: "Từng dạy hoặc làm việc cùng", SUPERVISION: "Quản lý trực tiếp", OTHER: "Khác" },
    samples: "Bài mẫu chuẩn", errors: "Lỗi thường gặp", ai: "Gợi ý của AI (chỉ tham khảo, không tính vào điểm)", aiAsk: "Xem gợi ý của AI", aiNote: "Chỉ xem được sau khi bạn đã lưu điểm, để điểm của bạn là độc lập.", aiFail: "AI chưa trả lời được. Điểm của bạn không bị ảnh hưởng.",
    // Trang của giám khảo
    meLead: "Chấm thử bài mẫu để kiểm tra cách chấm của bạn có khớp chuẩn chung không, và khai báo những người, đơn vị bạn có liên quan.",
    auth: "Được phép chấm đến", authNone: "không giới hạn", calib: "Hiệu chuẩn có hiệu lực đến", calibNone: "chưa hiệu chuẩn", rounds: "Đợt hiệu chuẩn", noRounds: "Chưa có đợt hiệu chuẩn nào.", rule: "Mỗi tiêu chí được lệch tối đa {d} bậc. Được sai tối đa {f} bài.",
    pass: "Đạt", notYet: "Chưa đạt", paper: "Bài {n}", send: "Nộp điểm bài này", once: "Mỗi bài chỉ chấm một lần. Đáp án hiện ra sau khi nộp.", you: "Bạn", std: "Chuẩn", dev: "Lệch nhiều nhất {n} bậc",
    conflicts: "Xung đột lợi ích đã khai", addConflict: "Khai báo thêm", party: "Tên người hoặc đơn vị", org: "Đơn vị đăng ký thi (hệ thống sẽ không giao bài của đơn vị này cho bạn)", orgNone: "Không thuộc danh sách", note: "Ghi chú", onePaper: "Một thí sinh (đã trả bài)", declare: "Khai báo", trainings: "Đào tạo",
    // Trang quản lý
    filesLead: "Cấp quyền chấm có thời hạn, ghi nhận đào tạo và theo dõi độ đồng thuận. Người hết hạn hoặc không đúng nhóm sẽ không được giao bài.",
    agree: "Độ đồng thuận giữa hai lượt chấm", agreeNone: "Chưa có bài nào đủ hai lượt chấm theo mức.", pairs: "{n} cặp điểm tiêu chí", exact: "trùng hoàn toàn", adj: "lệch không quá 1 bậc", kappa: "Kappa có trọng số", kappaHint: "Từ 0,6 trở lên là tốt, dưới 0,4 cần hiệu chuẩn lại.", bias: "So với người chấm cùng: {b} bậc, trùng {e}%",
    specialty: "Chuyên môn", pops: "Nhóm được chấm (để trống là tất cả)", lvls: "Bậc được chấm (để trống là tất cả)", until: "Được phép chấm đến ngày (để trống là không hạn)", grant: "Cấp quyền và hồ sơ", expired: "hết hạn",
    addTraining: "Ghi nhận đào tạo", tTitle: "Tên khóa", tProvider: "Nơi đào tạo", tOn: "Ngày hoàn thành", tHours: "Số giờ", tResult: "Kết quả",
    require: "Bắt buộc hiệu chuẩn trước khi được giao bài", requireOn: "Đang bật. Giám khảo chưa đạt hiệu chuẩn sẽ không được giao bài.", requireOff: "Đang tắt. Nên bật khi đã có bài mẫu được duyệt và giám khảo đã hiệu chuẩn.", turnOn: "Bật", turnOff: "Tắt",
    aiSwitch: "Gợi ý chấm của AI", aiOn: "Đang bật. Mỗi lần xem tốn phí dịch vụ AI.", aiOff: "Đang tắt. Khi bật, giám khảo xem được gợi ý sau khi đã lưu điểm; mỗi lần xem tốn phí dịch vụ AI.",
    newRound: "Mở đợt hiệu chuẩn", rTitle: "Tên đợt", rSamples: "Bài mẫu dùng trong đợt", rNoSamples: "Chưa có bài mẫu nào được duyệt. Hãy soạn và duyệt ở trang Bảng chấm và bài mẫu.", rDev: "Lệch tối đa (bậc)", rFailed: "Số bài được sai", rMonths: "Hiệu lực (tháng)", closeRound: "Đóng đợt", closed: "Đã đóng", opened: "Đang mở", resultLine: "{code}: {done} bài, sai {failed}",
    // Bảng chấm
    rbLead: "Tiêu chí, mô tả từng bậc, lỗi thường gặp và bài mẫu chuẩn của mỗi bảng chấm. Lời văn chỉ sửa được khi chưa có bài nào được chấm theo bảng đó.", common: "Bảng chấm chung", rbName: "Bảng chấm", crit: "Tiêu chí", smp: "Bài mẫu", tasks: "Nhiệm vụ dùng bảng này", drafts: "{n} chờ duyệt", inUse: "Bảng này đã dùng để chấm nên lời văn được khóa.",
    edit: "Sửa lời văn", weight: "trọng số {n}", critBelow: "Lỗi nghiêm trọng nếu dưới {l}", errorsHint: "Ghi các lỗi thí sinh hay mắc và cách chấm khi gặp", addSample: "Thêm bài mẫu", sTitle: "Tên bài mẫu", sBody: "Nội dung bài làm mẫu (không dùng bài thật có thông tin cá nhân)", sLevels: "Bậc chuẩn của từng tiêu chí", sWhy: "Giải thích vì sao cho các bậc này", approve: "Duyệt", retire: "Ngừng dùng", ownSample: "Người khác phải duyệt bài mẫu bạn soạn.", st: { DRAFT: "Chờ duyệt", APPROVED: "Đã duyệt", RETIRED: "Ngừng dùng" }, byWho: "Soạn: {a}", okWho: "duyệt: {b}",
  },
};
export default markingVi;
