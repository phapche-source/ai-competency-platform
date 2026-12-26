/** Vietnamese labels and groups for the role codes in public.roles. */
export const ROLE_LABEL: Record<string, string> = {
  PRODUCT_OWNER: "Quản trị sản phẩm",
  TECH_LEAD: "Quản trị kỹ thuật",
  DPO: "Bảo vệ dữ liệu cá nhân",
  EXECUTIVE: "Ban điều hành (chỉ xem báo cáo)",
  FRAMEWORK_OWNER: "Chủ khung năng lực",
  BLUEPRINT_OWNER: "Chủ ma trận đề",
  PSYCHOMETRIC_LEAD: "Trưởng nhóm đo lường",
  ITEM_AUTHOR: "Người soạn câu hỏi",
  ITEM_REVIEWER: "Người phản biện câu hỏi",
  SME_REVIEWER: "Thẩm định chuyên môn",
  FAIRNESS_REVIEWER: "Rà soát công bằng",
  ACCESSIBILITY_REVIEWER: "Rà soát tiếp cận",
  LOCALIZATION_REVIEWER: "Rà soát bản dịch",
  SECURITY_REVIEWER: "Phân loại bảo mật",
  EXAM_BOARD: "Hội đồng thi",
  EXAM_OPS: "Vận hành thi",
  CHIEF_RATER: "Trưởng ban chấm",
  RATER: "Giám khảo",
  PROCTOR: "Giám thị",
  LAB_INSTRUCTOR: "Giảng viên phòng lab",
  MODERATOR: "Giám khảo phân xử",
  FINANCE: "Kế toán",
  PARTNER: "Đối tác",
  PARTNER_ADMIN: "Quản trị đơn vị đối tác",
  PARTNER_STAFF: "Nhân sự đơn vị đối tác",
  CANDIDATE: "Thí sinh",
};

/** Group keys map to messages adm.roleGroup.*; role names to adm.role.*. */
export const ROLE_GROUPS: { title: string; codes: string[] }[] = [
  { title: "admin", codes: ["PRODUCT_OWNER", "TECH_LEAD", "DPO", "EXECUTIVE"] },
  { title: "academic", codes: ["FRAMEWORK_OWNER", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "ITEM_REVIEWER"] },
  { title: "review", codes: ["SME_REVIEWER", "FAIRNESS_REVIEWER", "ACCESSIBILITY_REVIEWER", "LOCALIZATION_REVIEWER", "SECURITY_REVIEWER"] },
  { title: "exam", codes: ["EXAM_BOARD", "EXAM_OPS", "CHIEF_RATER", "RATER", "MODERATOR", "PROCTOR", "LAB_INSTRUCTOR"] },
  { title: "other", codes: ["FINANCE", "PARTNER", "PARTNER_ADMIN", "PARTNER_STAFF", "CANDIDATE"] },
];

export const ROLE_ADMINS = ["PRODUCT_OWNER", "TECH_LEAD"];
