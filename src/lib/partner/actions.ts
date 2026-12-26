"use server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { formatVnd } from "@/lib/booking/types";
import { act, field, fields, rpc } from "@/lib/rpc";
import type { ActionResult } from "@/lib/rpc-error";
import { ORG_FIELDS } from "./types";

/* Who may do what is decided inside each database function. */
const ADMIN = "/quan-tri", PORTAL = "/doi-tac";
const where = (f: FormData) => (field(f, "area") === "portal" ? PORTAL : ADMIN);

export async function applyAction(f: FormData): Promise<ActionResult> {
  if (!(await getSessionUser())) return { error: (await getT()).t("pt.e.NOT_AUTHORIZED") };
  return act("app_partner_apply", { p_kind: field(f, "kind"), p: fields(f, ["name", "org_type", "contact_name", "seats", "note", ...ORG_FIELDS]) }, PORTAL, "pt.applySent");
}

export async function decideApplicationAction(f: FormData) {
  return act("app_partner_application_decide", { p_id: field(f, "id"), p_decision: field(f, "decision"), p_note: field(f, "note") || null }, ADMIN);
}

export async function saveOrgProfileAction(f: FormData): Promise<ActionResult> {
  const p = fields(f, ORG_FIELDS);
  if (where(f) === PORTAL) return act("app_partner_org_update", { p }, PORTAL);
  return act("aivac_admin_partner_org_save", { p_payload: { id: field(f, "id"), name: field(f, "name"), org_type: field(f, "org_type"), notes: field(f, "notes"), ...p } }, ADMIN);
}

export const setOrgActiveAction = async (f: FormData) => act("app_partner_org_set_active", { p_org: field(f, "id"), p_active: field(f, "active") === "1" }, ADMIN);

export async function saveContractAction(f: FormData) {
  return act("app_partner_contract_save", {
    p: { ...fields(f, ["id", "org_id", "contract_code", "title", "signed_date", "start_date", "end_date", "status", "document_ref", "note"]), frameworks: f.getAll("frameworks").map(String) },
  }, ADMIN);
}

export async function saveQuotaAction(f: FormData) {
  return act("app_partner_quota_save", { p: { ...fields(f, ["id", "org_id", "kind", "framework_code", "seats", "valid_from", "valid_to", "note"]), ...(f.has("is_active") ? { is_active: field(f, "is_active") === "1" } : {}) } }, ADMIN);
}

export async function inviteAction(f: FormData) {
  return act("app_partner_invite", { p_email: field(f, "email"), p_role: field(f, "role"), p_org: field(f, "org_id") || null }, where(f), "pt.sent");
}
export const cancelInviteAction = async (f: FormData) => act("app_partner_invite_cancel", { p_id: field(f, "id") }, where(f));
export const setMemberAction = async (f: FormData) => act("app_partner_member_set", { p_user: field(f, "user_id"), p_role: field(f, "role"), p_active: field(f, "active") === "1" }, where(f));

export async function saveVoucherAction(f: FormData) {
  return act("app_voucher_save", { p: { ...fields(f, ["code", "kind", "value", "max_uses", "org_id", "valid_from", "valid_to", "note"]), frameworks: f.getAll("frameworks").map(String) } }, ADMIN, "pt.vCreated");
}
export const setVoucherAction = async (f: FormData) => act("app_voucher_set_status", { p_id: field(f, "id"), p_status: field(f, "status") }, ADMIN);

export async function applyVoucherAction(f: FormData): Promise<ActionResult> {
  const { data, error } = await rpc<{ amount_after: number }>("app_voucher_apply", { p_code: field(f, "code"), p_booking_id: field(f, "booking_id") || null, p_batch_id: field(f, "batch_id") || null });
  if (error || !data) return { error: error ?? undefined };
  // The amount and the QR code on the page must change at once, or the old amount could be paid.
  revalidatePath("/", "layout");
  return { ok: (await getT()).t("pt.vApplied", { amount: formatVnd(data.amount_after) }) };
}

export async function saveRoomAction(f: FormData) {
  return act("app_center_room_save", {
    p: { ...fields(f, ["id", "center_id", "name", "capacity", "computer_count", "spare_computers", "cameras", "network_mbps", "accessible_seats"]), ups: f.get("ups") === "on" },
  }, where(f));
}
export async function saveProctorAction(f: FormData) {
  return act("app_center_proctor_save", { p: { ...fields(f, ["id", "center_id", "full_name", "email", "phone", "duty", "trained_on"]), ...(f.has("is_active") ? { is_active: field(f, "is_active") === "1" } : {}) } }, where(f));
}
export const saveCheckAction = async (f: FormData) => act("app_center_check_save", { p_center: field(f, "center_id"), p_code: field(f, "code"), p_result: field(f, "result"), p_note: field(f, "note") || null }, where(f));
export const signCenterAction = async (f: FormData) => act("app_center_signoff", { p_center: field(f, "center_id"), p_valid_until: field(f, "valid_until") || null, p_note: field(f, "note") || null }, ADMIN);
export const setCenterActiveAction = async (f: FormData) => act("app_center_set_active", { p_center: field(f, "center_id"), p_active: field(f, "active") === "1" }, ADMIN);

export async function saveCohortAction(f: FormData) {
  return act("app_partner_cohort_save", { p: { ...fields(f, ["id", "code", "name", "framework_code", "school_year", "campus_id", "note"]), ...(f.has("is_active") ? { is_active: field(f, "is_active") === "1" } : {}) } }, PORTAL);
}
export const removeCohortMemberAction = async (f: FormData) => act("app_partner_cohort_remove", { p_member: field(f, "id") }, PORTAL);

export const enrolCohortAction = async (f: FormData) => act("app_partner_cohort_enrol", { p_cohort: field(f, "cohort_id"), p_path: field(f, "path_id") }, PORTAL);

export async function saveBrandingAction(f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  const file = f.get("logo");
  let logo: { logo_mime?: string; logo_base64?: string } = {};
  if (file instanceof File && file.size) {
    if (file.size > 300 * 1024) return { error: t("pt.e.BAD_LOGO") };
    const b = Buffer.from(await file.arrayBuffer());
    // The first bytes say what the file really is, whatever its name.
    const mime = b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "image/png" : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : null;
    if (!mime) return { error: t("pt.e.BAD_LOGO") };
    logo = { logo_mime: mime, logo_base64: b.toString("base64") };
  }
  return act("app_partner_branding_save", { p: { ...fields(f, ["display_name", "primary_color", "footer_text"]), ...logo, remove_logo: f.get("remove_logo") === "on" } }, PORTAL);
}
