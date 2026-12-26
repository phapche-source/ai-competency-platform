import type { DATASETS } from "@/app/quan-tri/tich-hop/shared";

/** The columns of each export, in order. These codes are the shared standard: add new ones at the end, never rename. */
export const DATASET_COLUMNS: Record<(typeof DATASETS)[number], readonly string[]> = {
  candidates: ["booking_code", "candidate_code", "full_name", "date_of_birth", "email", "phone", "org_code", "framework_code", "exam_date", "start_time", "center_code", "status", "payment_status", "checked_in_at"],
  results: ["booking_code", "candidate_code", "full_name", "framework_code", "awarded_level", "outcome", "decided_at", "trial", "credential_code", "credential_status"],
  learners: ["org_code", "external_id", "full_name", "email", "phone", "date_of_birth", "grade", "class_name", "guardian_name", "guardian_phone", "status"],
  organisations: ["code", "name", "org_type", "province_name", "address", "tax_code", "contact_email", "contact_phone", "is_active"],
};
