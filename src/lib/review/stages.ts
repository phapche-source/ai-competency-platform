/**
 * Item review pipeline, mirroring lifecycle_transition_rules in the DB.
 * The DB is the authority (it re-checks role, separation of duties and required
 * prior reviews); this file only drives labels, defaults and checklists in the UI.
 */
export const STAGE_LABEL: Record<string, string> = {
  BLUEPRINT: "Theo ma trận",
  DRAFT: "Bản nháp",
  REVISION: "Cần sửa",
  SME_REVIEW: "Thẩm định chuyên môn",
  PSYCHOMETRIC_REVIEW: "Thẩm định đo lường",
  FAIRNESS_REVIEW: "Rà soát công bằng",
  ACCESSIBILITY_REVIEW: "Rà soát tiếp cận",
  LOCALIZATION_REVIEW: "Rà soát bản dịch",
  MEASUREMENT_EQUIVALENCE_REVIEW: "Tương đương đo lường Anh–Việt",
  SECURITY_CLASSIFICATION: "Phân loại bảo mật",
  PILOT_READY: "Sẵn sàng thử nghiệm",
  PILOT: "Đang thử nghiệm",
  POST_PILOT_REVIEW: "Rà soát sau thử nghiệm",
  APPROVAL_RELEASE: "Chờ Hội đồng phê duyệt",
  ACTIVE: "Đang sử dụng",
  MONITORING: "Theo dõi",
  QUARANTINED: "Tạm khóa",
  RETIRED: "Ngừng sử dụng",
};

/** Recommended forward path. Every stage before APPROVAL_RELEASE is needed for ACTIVE (SME, accessibility, security, equivalence for EN source). */
export const PIPELINE = [
  "DRAFT", "SME_REVIEW", "PSYCHOMETRIC_REVIEW", "FAIRNESS_REVIEW", "ACCESSIBILITY_REVIEW",
  "LOCALIZATION_REVIEW", "MEASUREMENT_EQUIVALENCE_REVIEW", "SECURITY_CLASSIFICATION", "APPROVAL_RELEASE", "ACTIVE",
];

export function recommendedNext(state: string): string | null {
  const i = PIPELINE.indexOf(state);
  return i >= 0 && i < PIPELINE.length - 1 ? PIPELINE[i + 1] : null;
}

/** Which content review a stage records before it moves on. */
export const STAGE_REVIEW: Record<string, string> = {
  SME_REVIEW: "SME_REVIEW",
  PSYCHOMETRIC_REVIEW: "PSYCHOMETRIC_REVIEW",
  FAIRNESS_REVIEW: "FAIRNESS_REVIEW",
  ACCESSIBILITY_REVIEW: "ACCESSIBILITY_REVIEW",
  LOCALIZATION_REVIEW: "LOCALIZATION_REVIEW",
  MEASUREMENT_EQUIVALENCE_REVIEW: "MEASUREMENT_EQUIVALENCE_REVIEW",
  SECURITY_CLASSIFICATION: "SECURITY_REVIEW",
};

export type Check = { key: string; label: string };

const EQUIVALENCE: Check[] = [
  { key: "semantic", label: "Nghĩa bản Việt tương đương bản Anh" },
  { key: "terminology", label: "Thuật ngữ AI dịch đúng và nhất quán" },
  { key: "instruction", label: "Yêu cầu đề bài rõ như bản gốc" },
  { key: "difficulty", label: "Độ khó không đổi sau khi dịch" },
  { key: "answerKey", label: "Đáp án đúng vẫn đúng ở bản Việt" },
  { key: "leakage", label: "Bản dịch không gợi ý đáp án" },
  { key: "cultural", label: "Phù hợp bối cảnh Việt Nam" },
];

export const CHECKLIST: Record<string, Check[]> = {
  SME_REVIEW: [
    { key: "alignment", label: "Đo đúng năng lực V-THRIVE được gán" },
    { key: "level", label: "Phù hợp cấp độ L1–L5 được gán" },
    { key: "key_correct", label: "Đáp án đúng là duy nhất và chính xác" },
    { key: "distractors", label: "Phương án nhiễu hợp lý, không lộ đáp án" },
    { key: "currency", label: "Nội dung AI còn cập nhật, không sai sự thật" },
  ],
  PSYCHOMETRIC_REVIEW: [
    { key: "difficulty", label: "Độ khó Dễ/TB/Khó phù hợp" },
    { key: "one_construct", label: "Chỉ đo một năng lực, không lẫn kỹ năng đọc" },
    { key: "no_cue", label: "Không có gợi ý hình thức (độ dài, từ khóa)" },
  ],
  FAIRNESS_REVIEW: [
    { key: "bias", label: "Không thiên lệch giới, vùng miền, dân tộc, tôn giáo" },
    { key: "context", label: "Bối cảnh quen thuộc với cả 6 nhóm đối tượng" },
  ],
  ACCESSIBILITY_REVIEW: [
    { key: "readable", label: "Ngôn ngữ đơn giản, đọc được bằng trình đọc màn hình" },
    { key: "no_visual_only", label: "Không phụ thuộc màu sắc hay hình ảnh" },
  ],
  LOCALIZATION_REVIEW: EQUIVALENCE,
  MEASUREMENT_EQUIVALENCE_REVIEW: EQUIVALENCE,
  SECURITY_CLASSIFICATION: [
    { key: "no_leak", label: "Câu hỏi chưa xuất hiện công khai" },
    { key: "class_ok", label: "Mức bảo mật phù hợp" },
  ],
};
