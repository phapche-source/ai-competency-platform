"use server";
import { headers } from "next/headers";
import { createUserClient } from "@/lib/supabase/server";

export async function signUp(_prev: { error?: string; ok?: boolean } | undefined, form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Email không hợp lệ." };
  if (password.length < 8) return { error: "Mật khẩu cần ít nhất 8 ký tự." };
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const supabase = await createUserClient();
  const { error } = await supabase.auth.signUp({
    email, password,
    options: { data: { display_name: name || null }, emailRedirectTo: `${origin}/dang-nhap` },
  });
  if (error) {
    if (/chưa được mời|INVITE_ONLY|Database error saving new user/i.test(error.message))
      return { error: "Email này chưa được mời tham gia. Vui lòng liên hệ quản trị AIVAC để được gửi lời mời." };
    if (/already registered/i.test(error.message)) return { error: "Email này đã có tài khoản. Vui lòng đăng nhập." };
    return { error: "Không đăng ký được: " + error.message };
  }
  return { ok: true };
}
