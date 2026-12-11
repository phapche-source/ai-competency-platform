import "server-only";
import { redirect } from "next/navigation";
import { createUserClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";

export type SessionUser = { id: string; email: string | null; roles: string[] };

/** Staff roles allowed into the admin area (quản trị). */
export const STAFF_ROLES = [
  "PRODUCT_OWNER", "TECH_LEAD", "PSYCHOMETRIC_LEAD", "CHIEF_RATER", "DPO", "EXAM_OPS",
  "ITEM_AUTHOR", "ITEM_REVIEWER", "FRAMEWORK_OWNER", "BLUEPRINT_OWNER", "SME_REVIEWER",
  "LOCALIZATION_REVIEWER", "SECURITY_REVIEWER", "EXAM_BOARD", "MODERATOR", "RATER",
  "FAIRNESS_REVIEWER", "ACCESSIBILITY_REVIEWER", "EXECUTIVE",
];

/** Roles that may import or edit the item bank. */
export const BANK_EDITORS = ["PRODUCT_OWNER", "ITEM_AUTHOR", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD"];

export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createUserClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;

  // Same rule as public.has_any_role(): ACTIVE, in effect, GLOBAL scope.
  const now = new Date().toISOString();
  const { data: rows } = await adminClient()
    .from("role_assignments")
    .select("status, effective_from, effective_to, scope_type, roles(code)")
    .eq("user_id", data.user.id)
    .eq("status", "ACTIVE")
    .eq("scope_type", "GLOBAL")
    .lte("effective_from", now);

  const roles = (rows ?? [])
    .filter((r) => !r.effective_to || r.effective_to > now)
    .map((r) => (r.roles as unknown as { code: string } | null)?.code)
    .filter((c): c is string => Boolean(c));

  return { id: data.user.id, email: data.user.email ?? null, roles };
}

export function hasAnyRole(user: SessionUser | null, codes: string[]) {
  return Boolean(user && user.roles.some((r) => codes.includes(r)));
}

/** Use at the top of every admin page and server action. */
export async function requireRole(codes: string[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/dang-nhap");
  if (!hasAnyRole(user, codes)) redirect("/khong-co-quyen");
  return user;
}
