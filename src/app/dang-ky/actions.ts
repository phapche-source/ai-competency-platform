"use server";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { requestOrigin, safeNext } from "@/lib/origin";

type State = { error?: string; exists?: boolean; ok?: boolean; email?: string } | undefined;

export async function signUp(_prev: State, form: FormData): Promise<State> {
  const { t } = await getT();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: t("auth.errEmail"), email };
  if (password.length < 8) return { error: t("auth.errPassword"), email };
  if (form.get("terms") !== "on") return { error: t("acct.termsRequired"), email };
  const next = safeNext(form.get("next"));
  const origin = await requestOrigin();
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: {
      data: { display_name: name || null, terms_accepted_at: new Date().toISOString(), terms_version: "2026-12" },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next || "/dang-ky-thi")}`,
    },
  });
  if (error) {
    if (/chưa được mời|INVITE_ONLY|Database error saving new user/i.test(error.message)) return { error: t("auth.errNotInvited"), email };
    if (/already registered/i.test(error.message)) return { exists: true, email };
    if (/rate limit|too many/i.test(error.message)) return { error: t("acct.rateLimited"), email };
    return { error: t("auth.errOther", { msg: error.message }), email };
  }
  // Supabase hides existing accounts: it answers "ok" with no identities and sends nothing.
  if (data.user && (data.user.identities?.length ?? 0) === 0) return { exists: true, email };
  if (data.session) redirect(next || "/dang-ky-thi");
  return { ok: true, email };
}

/** "Gửi lại thư xác nhận". */
export async function resendConfirmation(email: string): Promise<{ ok?: boolean; error?: string }> {
  const { t } = await getT();
  const origin = await requestOrigin();
  const supabase = await createUserClient();
  const { error } = await supabase.auth.resend({
    type: "signup", email: email.trim().toLowerCase(),
    options: { emailRedirectTo: `${origin}/auth/callback?next=/dang-ky-thi` },
  });
  if (error) return { error: /rate limit|too many|seconds/i.test(error.message) ? t("acct.rateLimited") : t("auth.errOther", { msg: error.message }) };
  return { ok: true };
}
