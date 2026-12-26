/** Bảo mật, dữ liệu cá nhân, tích hợp và quản trị hệ thống (chỉ nhân sự thấy). */
const sysadminVi = {
  sx: {
    navSecurity: "Bảo mật", save: "Lưu", add: "Thêm", close: "Đóng", reason: "Lý do", none: "Chưa có mục nào.", yes: "Có", no: "Không", date: "Ngày", status: "Trạng thái", note: "Ghi chú", who: "Người", action: "Việc", saved: "Đã lưu.", export: "Xuất CSV",
    needSql: "Chức năng này chờ cập nhật database.",
    mfaTab: "Xác thực hai lớp", mfaTitle: "Xác thực hai lớp của nhân sự", mfaLead: "Đang có {on} trên {all} nhân sự đã bật. Mỗi người tự bật ở mục Bảo mật tài khoản.",
    mfaMine: "Mở bảo mật tài khoản của tôi", mfaFree: "Hiện chưa bắt buộc ai.", mfaFrom: "Bắt buộc từ {date}.",
    mfaWhen: "Bắt buộc từ ngày", mfaApply: "Đặt ngày bắt buộc", mfaCancel: "Bỏ bắt buộc", mfaNote: "Đến ngày này, người chưa bật vẫn đăng nhập được và được đưa đến trang bật, không bị khóa ngoài. Người đặt ngày phải tự bật trước và đã lưu mã khôi phục.",
    mfaApplyConfirm: "Bắt buộc xác thực hai lớp với toàn bộ nhân sự từ ngày này?",
    mfaRecovery: "Mã khôi phục còn", lastSignIn: "Đăng nhập gần nhất", mfaReset: "Gỡ lớp hai", mfaResetTitle: "Gỡ xác thực hai lớp cho {email}", mfaResetLead: "Chỉ gỡ sau khi đã gọi điện hoặc gặp trực tiếp để xác minh. Người này bị đăng xuất khỏi mọi thiết bị rồi đăng nhập lại bằng mật khẩu và cài lại.",
    logVerify: "Kiểm tra nhật ký có bị sửa không", logNoSeal: "Chưa có lô niêm phong nào, {n} việc đang chờ. Hệ thống tự niêm phong mỗi giờ.",
    logOk: "Nhật ký nguyên vẹn: {events} việc trong {seals} lô, đến {to}. Mã lô cuối: {hash}", logBad: "Lô {n} không khớp: có dòng bị sửa hoặc xóa trong khoảng {from} đến {to}. Hãy mở sổ sự cố.",
    e: {
      ENABLE_OWN_MFA_FIRST: "Hãy bật xác thực hai lớp cho tài khoản của bạn trước, rồi đăng nhập lại bằng mã.", NEED_RECOVERY_CODES: "Hãy tạo và lưu mã khôi phục cho tài khoản của bạn trước.", CANNOT_RESET_SELF: "Không tự gỡ cho mình ở đây. Hãy dùng mã khôi phục hoặc nhờ quản trị khác.", MFA_REQUIRED: "Hãy nhập mã xác thực hai lớp trước.",
    },
  },
};
export default sysadminVi;
