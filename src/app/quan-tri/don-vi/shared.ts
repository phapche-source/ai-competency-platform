/** Same roles as aivac_partner_batch_preview / _confirm for staff acting on an organisation's behalf. */
export const PARTNER_ROLES = ["EXAM_OPS", "PRODUCT_OWNER", "TECH_LEAD"];
export const MAX_ROSTER = 500;
/** Provisional population to programme codes, as in aivac_core.framework_to_program. */
export const PROGRAM: Record<string, string> = { F1: "AIS", F2: "AIU", F3: "AIE", F4: "AIV", F5: "AIT", F6: "AIL" };

export type PreviewRow = {
  row_number: number; full_name: string | null; email: string | null; phone: string | null; date_of_birth: string | null;
  validation_status: "VALID" | "ERROR" | "DUPLICATE"; error_codes: string[];
};
export type Preview = { batch_id: string; total: number; valid: number; error: number; duplicate: number; rows: PreviewRow[] };
export type Confirmed = { batch_code: string; created: number; failed: number; amount_vnd: number };
