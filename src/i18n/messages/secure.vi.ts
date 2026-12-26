/** Bảo mật tài khoản (thí sinh và nhân sự cùng thấy). */
const secureVi = {
  mfa: {
    title: "Xác thực hai lớp", on: "Đang bật", off: "Chưa bật",
    lead: "Khi đăng nhập, ngoài mật khẩu bạn nhập thêm mã 6 số từ ứng dụng trên điện thoại. Người khác biết mật khẩu cũng không vào được.",
    turnOn: "Bật xác thực hai lớp", step1: "Cài ứng dụng Google Authenticator hoặc Microsoft Authenticator trên điện thoại.",
    step2: "Mở ứng dụng, chọn thêm tài khoản và quét mã này:", qrAlt: "Mã QR để thêm tài khoản AIVAC vào ứng dụng xác thực", manual: "Không quét được? Nhập tay khóa:",
    step3: "Nhập mã 6 số đang hiện trong ứng dụng:", confirm: "Xác nhận", code: "Mã 6 số",
    phone: "Điện thoại {n}", remove: "Gỡ", addPhone: "Thêm điện thoại dự phòng", newCodes: "Tạo mã khôi phục mới", codesLeft: "Còn {n} mã khôi phục chưa dùng.",
    newCodesConfirm: "Các mã khôi phục cũ sẽ hết tác dụng. Tạo bộ mới?", offConfirm: "Gỡ điện thoại này khỏi tài khoản? Nếu đây là máy duy nhất, xác thực hai lớp sẽ tắt.",
    codesTitle: "Lưu 10 mã khôi phục", codesLead: "Khi mất điện thoại, nhập một mã này để vào lại tài khoản. Mỗi mã dùng một lần. Cất ở nơi an toàn, không để chung với mật khẩu. Mã chỉ hiện lần này.",
    fileTitle: "Mã khôi phục tài khoản AIVAC", download: "Tải về máy", print: "In ra giấy", savedThem: "Tôi đã lưu các mã này ở nơi an toàn", done: "Xong",
    askTitle: "Nhập mã xác thực", askLead: "Mở ứng dụng xác thực trên điện thoại và nhập mã 6 số của tài khoản AIVAC.",
    lostPhone: "Mất điện thoại hoặc không lấy được mã?", lostLead: "Nhập một mã khôi phục đã lưu. Lớp xác thực cũ sẽ được gỡ và bạn cài lại trên điện thoại mới.",
    recoveryCode: "Mã khôi phục", useRecovery: "Dùng mã khôi phục", lostAll: "Không còn mã khôi phục? Liên hệ quản trị AIVAC tại admin@aivac.vn để được gỡ sau khi xác minh danh tính.",
    badCode: "Mã không đúng hoặc đã hết hạn. Hãy nhập mã mới nhất trong ứng dụng.", badRecovery: "Mã khôi phục không đúng hoặc đã dùng.", tooMany: "Bạn đã thử quá nhiều lần. Hãy chờ 15 phút rồi thử lại.",
    tryAgain: "Chưa thực hiện được. Hãy tải lại trang rồi thử lại.", codesFailed: "Đã bật xác thực hai lớp nhưng chưa tạo được mã khôi phục. Hãy tải lại trang và bấm Tạo mã khôi phục mới.",
    recovered: "Đã vào lại được tài khoản. Lớp xác thực cũ đã gỡ, hãy bật lại trên điện thoại mới.",
    requiredNow: "Vai trò của bạn cần xác thực hai lớp. Hãy bật ở đây, mất khoảng 2 phút, rồi tiếp tục công việc.", requiredSoon: "Từ {date}, vai trò của bạn cần xác thực hai lớp. Hãy bật trước để không bị gián đoạn.",
    devices: "Thiết bị đang đăng nhập", devicesLead: "Thấy thiết bị lạ? Hãy đăng xuất thiết bị đó rồi đổi mật khẩu.", thisDevice: "Thiết bị này",
    since: "Đăng nhập {date}", lastSeen: "Dùng gần nhất {date}", signOutDevice: "Đăng xuất", signOutOthers: "Đăng xuất mọi thiết bị khác",
  },
};
export default secureVi;
