/** Đồng ý xử lý dữ liệu cá nhân (thí sinh thấy) và giấy đồng ý phụ huynh (nhà trường thấy). */
const consentVi = {
  cs: {
    title: "Đồng ý xử lý dữ liệu", lead: "Bạn xem lại những gì mình đã đồng ý và rút lại bất cứ lúc nào. Rút lại không ảnh hưởng đến việc xử lý đã làm trước đó.",
    never: "Bạn chưa đồng ý mục này.", agreed: "Đã đồng ý ngày {date} (chính sách {version}).", withdrawn: "Đã rút lại ngày {date} (chính sách {version}).",
    withdraw: "Rút lại đồng ý", agree: "Tôi đồng ý", agreedOk: "Đã ghi nhận đồng ý.", withdrawnOk: "Đã ghi nhận. Bộ phận bảo vệ dữ liệu sẽ xử lý và trả lời bạn ở mục bên dưới.",
    confirm: "Rút lại đồng ý: {what}?", upcoming: "Bạn có ca thi ngày {date}. Khi đã rút lại, bạn có thể không vào được phòng thi đó.",
    type: { BIOMETRIC_PROCESSING: "Dùng ảnh chân dung để đối chiếu khuôn mặt", ID_DOCUMENT: "Lưu ảnh và số giấy tờ tùy thân", PROCTORING_RECORDING: "Chụp ảnh giám sát trong lúc thi" },
    effect: { BIOMETRIC_PROCESSING: "Nếu rút lại, cán bộ sẽ đối chiếu trực tiếp tại điểm thi.", ID_DOCUMENT: "Nếu rút lại, bạn cần mang giấy tờ gốc và xác minh lại trước ca thi tiếp theo.", PROCTORING_RECORDING: "Bài thi có giám sát cần mục này." },
    askTitle: "Yêu cầu xem, sửa, xóa hoặc hạn chế dùng dữ liệu của tôi", askLead: "Chúng tôi phản hồi trong 2 ngày làm việc. Kết quả thi và chứng chỉ đã cấp có thể phải giữ theo quy định.",
    kindLabel: "Yêu cầu", detail: "Nội dung cụ thể", send: "Gửi yêu cầu", sent: "Đã gửi yêu cầu.", mine: "Yêu cầu của tôi", sentDue: "Gửi ngày {sent}, trả lời xong trước {due}.",
    kind: { WITHDRAW: "Rút lại đồng ý", VIEW: "Xem dữ liệu của tôi", CORRECT: "Sửa dữ liệu sai", DELETE: "Xóa dữ liệu", RESTRICT: "Hạn chế dùng dữ liệu", OBJECT: "Phản đối việc xử lý" },
    st: { NEW: "Mới nhận", IN_PROGRESS: "Đang xử lý", DONE: "Đã xong", REJECTED: "Không thực hiện được" },
    e: { PROFILE_REQUIRED: "Hãy lưu hồ sơ trước.", DETAIL_REQUIRED: "Hãy ghi rõ hơn bạn cần gì.", TOO_MANY_REQUESTS: "Bạn đang có nhiều yêu cầu chờ trả lời. Hãy đợi các yêu cầu đó xong.", NOT_AUTHENTICATED: "Hãy đăng nhập lại." },
  },
  gc: {
    title: "Giấy đồng ý của phụ huynh", lead: "Học sinh dưới 18 tuổi cần có đồng ý của cha mẹ hoặc người giám hộ, và bản thân em đồng ý, mới được vào thi chính thức. Nhà trường thu giấy theo lớp rồi nhập ở đây.",
    org: "Đơn vị", choose: "Chọn đơn vị", open: "Mở danh sách", done: "Đã có đồng ý: {n} trên {all} học sinh.", grade: "Lớp", all: "Tất cả lớp",
    pupil: "Học sinh", dob: "Ngày sinh", examDate: "Ngày thi", guardian: "Họ tên phụ huynh", relation: "Quan hệ", phone: "Điện thoại", agrees: "Học sinh đồng ý", state: "Tình trạng",
    ok: "Đã có", missing: "Chưa có", noPupils: "Đơn vị này chưa có học sinh dưới 18 tuổi trong các ca thi sắp tới.", father: "Cha", mother: "Mẹ", other: "Người giám hộ khác",
    selected: "Đã chọn {n} học sinh", pickAll: "Chọn tất cả em chưa có", paper: "Số hoặc tên tập hồ sơ giấy nhà trường đang giữ", file: "Bản chụp hoặc bản quét (PDF, JPG, PNG, tối đa 10 MB)",
    sure: "Nhà trường xác nhận đã nhận giấy có chữ ký của phụ huynh và đã hỏi ý kiến học sinh.", submit: "Ghi nhận đồng ý", saved: "Đã ghi nhận {n} học sinh.",
    revoked: "Đã rút lại.", revoke: "Rút lại", revokeTitle: "Rút lại đồng ý của {name}", reason: "Lý do", view: "Xem giấy", notOrg: "Tài khoản này chưa gắn với đơn vị nào.",
    e: { NOTHING_SELECTED: "Hãy chọn ít nhất một học sinh.", PAPER_REQUIRED: "Hãy ghi số hồ sơ giấy hoặc tải bản quét.", GUARDIAN_DETAILS_REQUIRED: "Thiếu họ tên, quan hệ hoặc số điện thoại phụ huynh của {msg}.", STUDENT_MUST_AGREE: "Chưa đánh dấu học sinh đồng ý: {msg}.", BOOKING_NOT_FOUND: "Không tìm thấy học sinh này trong đơn vị.", REASON_REQUIRED: "Hãy ghi lý do (ít nhất 5 ký tự).", ORG_REQUIRED: "Hãy chọn đơn vị.", NOT_AUTHORIZED: "Bạn không có quyền với đơn vị này.", BAD_FILE: "Tệp phải là PDF, JPG hoặc PNG, tối đa 10 MB." },
  },
};
export default consentVi;
