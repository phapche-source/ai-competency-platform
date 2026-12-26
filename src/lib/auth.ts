import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createUserClient } from "@/lib/supabase/server";

/** "challenge": two-step sign-in is on and the code was not entered yet. "setup": it is required and not set up yet. */
export type MfaState = "ok" | "challenge" | "setup";
export type SessionUser = { id: string; email: string | null; roles: string[]; mfa: MfaState; staff: boolean; denied?: [string, string][]; unread?: number };
type SessionInfo = { roles: string[]; staff: boolean; mfa: MfaState; scoped?: string[]; denied?: [string, string][]; unread?: number };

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

/** Roles held for one F group ("ITEM_AUTHOR:TRACK") or one exam centre only. The database limits what they see. */
export const TRACK_ROLES = ["ITEM_AUTHOR", "ITEM_REVIEWER", "SME_REVIEWER", "FAIRNESS_REVIEWER", "ACCESSIBILITY_REVIEWER", "LOCALIZATION_REVIEWER", "SECURITY_REVIEWER", "PSYCHOMETRIC_LEAD"].map((r) => `${r}:TRACK`);
export const CENTER_ROLES = ["EXAM_OPS:CENTER"];

/** Roles that run the check-in desk and may see confirmed candidates. */
export const CHECKIN_ROLES = ["EXAM_OPS", "PRODUCT_OWNER", "EXAM_BOARD"];

/** Roles that may import or edit the item bank. */
export const BANK_EDITORS = ["PRODUCT_OWNER", "ITEM_AUTHOR", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD"];

/** Whether an owner turned this role off for a page (Bảo mật > Tách nhiệm). The overview address does not cover the pages below it. */
export function isDenied(denied: [string, string][] | undefined, path: string, role: string) {
  return Boolean(denied?.some(([p, r]) => r === role && r !== "PRODUCT_OWNER" && (path === p || (p !== "/quan-tri" && path.startsWith(`${p}/`)))));
}

/** The signed-in user, asked once per request however many components need it. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createUserClient();
  // Visitors have no session cookie: skip both calls.
  const { data: local } = await supabase.auth.getSession();
  if (!local.session) return null;
  const [{ data, error }, mine] = await Promise.all([supabase.auth.getUser(), supabase.rpc("app_session_info")]);
  // The auth server could not be asked: that is a fault to retry, not a visitor to send to the sign-in page.
  if (error && isAuthRetryableFetchError(error)) throw error;
  if (!data.user) return null;

  const info = mine.error ? null : (mine.data as SessionInfo | null);
  if (info) {
    const path = (await headers()).get("x-path") ?? "";
    const roles = info.roles.filter((r) => !isDenied(info.denied, path, r));
    return { id: data.user.id, email: data.user.email ?? null, roles: [...roles, ...(info.scoped ?? [])], mfa: info.mfa, staff: info.staff, denied: info.denied, unread: info.unread };
  }

  // The database has no app_session_info yet (or it failed): app_my_roles(), then has_any_role() per code (same rule).
  let roles: string[] = [];
  const list = await supabase.rpc("app_my_roles");
  if (!list.error && Array.isArray(list.data)) {
    roles = list.data as string[];
  } else {
    const checks = await Promise.all(
      ALL_ROLES.map(async (code) => {
        const r = await supabase.rpc("has_any_role", { p_codes: [code] });
        return r.data === true ? code : null;
      }),
    );
    roles = checks.filter((c): c is string => Boolean(c));
  }

  return { id: data.user.id, email: data.user.email ?? null, roles, mfa: "ok", staff: roles.some((r) => STAFF_ROLES.includes(r)) };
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

/** Sends the person to enter their code, or to set two-step sign-in up when it is required. */
export async function requireSecondStep(user: SessionUser) {
  if (user.mfa === "ok") return;
  const path = (await headers()).get("x-path") ?? "/";
  redirect(user.mfa === "challenge" ? `/xac-thuc-2-lop?next=${encodeURIComponent(path)}` : "/tai-khoan/bao-mat?batbuoc=1");
}

/** Use at the top of every admin page and server action. */
export async function requireRole(codes: string[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/dang-nhap");
  await requireSecondStep(user);
  if (!hasAnyRole(user, codes)) redirect("/khong-co-quyen");
  return user;
}
