"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";

export async function signUp(_prev: { error?: string; ok?: boolean } | undefined, form: FormData) {
  const { t } = await getT();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: t("auth.errEmail") };
  if (password.length < 8) return { error: t("auth.errPassword") };
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const next = String(form.get("next") ?? "");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "";
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { data: { display_name: name || null }, emailRedirectTo: `${origin}/dang-nhap${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ""}` },
  });
  if (error) {
    if (/chưa được mời|INVITE_ONLY|Database error saving new user/i.test(error.message))
      return { error: t("auth.errNotInvited") };
    if (/already registered/i.test(error.message)) return { error: t("auth.errExists") };
    return { error: t("auth.errOther", { msg: error.message }) };
  }
  // Email confirmation off: already signed in, continue where the candidate was.
  if (data.session && safeNext) redirect(safeNext);
  return { ok: true };
}
