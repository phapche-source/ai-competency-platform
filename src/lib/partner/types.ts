export type Org = {
  id: string; code: string; name: string; org_type: string | null; is_active: boolean; province_name: string | null; address: string | null; tax_code: string | null;
  contact_email: string | null; contact_phone: string | null; legal_representative_name: string | null; legal_representative_title: string | null;
  legal_representative_email: string | null; legal_representative_phone: string | null; safety_officer_name: string | null; safety_officer_phone: string | null; safety_officer_email: string | null;
};
export type Contract = {
  id: string; contract_code: string; title: string | null; frameworks: string[]; signed_date: string | null; start_date: string; end_date: string;
  document_ref: string | null; note: string | null; status: string;
};
export type Quota = { id: string; kind: string; framework_code: string | null; seats: number; used: number; valid_from: string; valid_to: string; is_active: boolean; note: string | null };
export type Campus = { id: string; code: string; name: string; city: string | null; address: string | null; is_active: boolean };
export type Member = { user_id: string; email: string | null; name: string | null; partner_role: string; is_active: boolean };
export type Invite = { id: string; email: string; partner_role: string; created_at: string };
export type People = { members: Member[]; invites: Invite[] };
export type MyApplication = { id: string; kind: string; name: string; status: string; submitted_at: string; decision_note: string | null };
export type PartnerMe = { org: Org | null; partner_role: string | null; contracts: Contract[] | null; quotas: Quota[] | null; campuses: Campus[]; applications: MyApplication[] };
export type CenterCard = {
  id: string; code: string; name: string; city: string; address: string; phone: string; email: string; manager: string | null; is_active: boolean; owner_org_id: string | null; owner_name: string | null;
  rooms: { id: string; code: string; name: string; capacity: number; computer_count: number; is_active: boolean; equipment: Partial<Record<"spare_computers" | "cameras" | "network_mbps" | "accessible_seats", number>> & { ups?: boolean } }[];
  proctors: { id: string; full_name: string; email: string | null; phone: string | null; duty: string; trained_on: string | null; is_active: boolean }[];
  checks: { code: string; required: boolean; title_vi: string; title_en: string; result: "PASS" | "FAIL" | "NA" | null; note: string | null; checked_at: string | null }[];
  signoff: { valid_until: string; signed_at: string; note: string | null; signed_by: string | null } | null;
};
export type Compliance = {
  total: number; complete: number;
  rows: { id: string; candidate_code: string; full_name: string; email: string; exam_date: string; framework_code: string | null; hold_status: string; minor: boolean; missing: string[]; has_accommodation: boolean }[];
};
export const ORG_TYPES = ["PRIMARY_SCHOOL", "LOWER_SECONDARY_SCHOOL", "UPPER_SECONDARY_SCHOOL", "UNIVERSITY", "COLLEGE_VOCATIONAL", "DOE", "ENTERPRISE"];
export const ORG_FIELDS = ["province_name", "address", "tax_code", "contact_email", "contact_phone", "legal_representative_name", "legal_representative_title", "legal_representative_email", "legal_representative_phone", "safety_officer_name", "safety_officer_phone", "safety_officer_email"];
