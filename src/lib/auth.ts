import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createUserClient } from "@/lib/supabase/server";

export type SessionUser = { id: string; email: string | null; roles: string[] };

/** Staff roles allowed into the admin area (quản trị). */
export const STAFF_ROLES = [
  "PRODUCT_OWNER", "TECH_LEAD", "PSYCHOMETRIC_LEAD", "CHIEF_RATER", "DPO", "EXAM_OPS",
  "ITEM_AUTHOR", "ITEM_REVIEWER", "FRAMEWORK_OWNER", "BLUEPRINT_OWNER", "SME_REVIEWER",
  "LOCALIZATION_REVIEWER", "SECURITY_REVIEWER", "EXAM_BOARD", "MODERATOR", "RATER",
  "FAIRNESS_REVIEWER", "ACCESSIBILITY_REVIEWER", "EXECUTIVE", "FINANCE",
];

/** Venue staff: see only the exam shifts they are assigned to (the database checks the assignment). */
export const VENUE_ROLES = ["PROCTOR", "LAB_INSTRUCTOR"];

const ALL_ROLES = [...STAFF_ROLES, ...VENUE_ROLES, "CANDIDATE", "PARTNER", "PARTNER_ADMIN", "PARTNER_STAFF"];

/** Roles that run the check-in desk and may see confirmed candidates. */
export const CHECKIN_ROLES = ["EXAM_OPS", "PRODUCT_OWNER", "EXAM_BOARD"];

/** Roles that may import or edit the item bank. */
export const BANK_EDITORS = ["PRODUCT_OWNER", "ITEM_AUTHOR", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD"];

/** The signed-in user, asked once per request however many components need it. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createUserClient();
  // Visitors have no session cookie: skip both calls.
  const { data: local } = await supabase.auth.getSession();
  if (!local.session) return null;
  const [{ data, error }, mine] = await Promise.all([supabase.auth.getUser(), supabase.rpc("app_my_roles")]);
  // The auth server could not be asked: that is a fault to retry, not a visitor to send to the sign-in page.
  if (error && isAuthRetryableFetchError(error)) throw error;
  if (!data.user) return null;

  // Preferred: one call to app_my_roles(). Fallback: has_any_role() per code (same rule: ACTIVE, in effect, GLOBAL).
  let roles: string[] = [];
  if (!mine.error && Array.isArray(mine.data)) {
    roles = mine.data as string[];
  } else {
    const checks = await Promise.all(
      ALL_ROLES.map(async (code) => {
        const r = await supabase.rpc("has_any_role", { p_codes: [code] });
        return r.data === true ? code : null;
      }),
    );
    roles = checks.filter((c): c is string => Boolean(c));
  }

  return { id: data.user.id, email: data.user.email ?? null, roles };
});

/**
 * Signed in, judged from the signed token alone (no call to the auth server). For the exam's
 * frequent saves, where the database checks again that the caller owns the exam.
 */
export async function hasSession(): Promise<boolean> {
  const supabase = await createUserClient();
  const { data } = await supabase.auth.getClaims();
  return Boolean(data?.claims.sub);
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
