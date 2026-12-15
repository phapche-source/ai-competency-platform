"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { ROLE_ADMINS, ROLE_LABEL } from "@/lib/roles";
import { createUserClient } from "@/lib/supabase/server";

const Code = z.string().refine((c) => c in ROLE_LABEL, "Vai trò không hợp lệ");

function vi(msg: string) {
  if (/sod_violation/.test(msg)) return "Không được tự cấp vai trò quyền cao cho chính mình. Nhờ một quản trị khác cấp.";
  if (/insufficient_privilege/.test(msg)) return "Chỉ Quản trị sản phẩm hoặc Quản trị kỹ thuật được cấp vai trò.";
  return msg;
}

export async function setRoleAction(userId: string, code: string, on: boolean) {
  await requireRole(ROLE_ADMINS);
  if (!z.string().uuid().safeParse(userId).success || !Code.safeParse(code).success) return { error: "Tham số không hợp lệ." };
  const supabase = await createUserClient();
  const { error } = await supabase.rpc(on ? "vthrive_assign_role" : "vthrive_revoke_role", {
    p_user_id: userId, p_role_code: code, p_reason: on ? "Cấp qua trang Người dùng" : "Thu hồi qua trang Người dùng",
  });
  if (error) return { error: vi(error.message) };
  revalidatePath("/quan-tri/nguoi-dung");
  return { ok: true };
}

const Invite = z.object({
  email: z.string().trim().toLowerCase().email(),
  label: z.string().trim().max(120).optional(),
  roles: z.array(Code).max(10),
});

export async function inviteAction(_prev: { error?: string; ok?: string } | undefined, form: FormData) {
  const user = await requireRole(ROLE_ADMINS);
  const p = Invite.safeParse({ email: form.get("email"), label: form.get("label") || undefined, roles: form.getAll("roles") });
  if (!p.success) return { error: "Email hoặc vai trò không hợp lệ." };
  const supabase = await createUserClient();
  const { data: me } = await supabase.from("users").select("tenant_id").eq("id", user.id).maybeSingle();
  const { error } = await supabase.from("role_invitations").insert({
    email: p.data.email, role_codes: p.data.roles, ban_label: p.data.label ?? null,
    status: "PENDING", invited_by: user.id, tenant_id: me?.tenant_id ?? null,
  });
  if (error) return { error: error.message };
  revalidatePath("/quan-tri/nguoi-dung");
  return { ok: `Đã mời ${p.data.email}. Người này vào trang Đăng ký bằng đúng email đó, vai trò sẽ được cấp tự động.` };
}

export async function cancelInviteAction(id: string) {
  await requireRole(ROLE_ADMINS);
  if (!z.string().uuid().safeParse(id).success) return { error: "Tham số không hợp lệ." };
  const supabase = await createUserClient();
  const { error } = await supabase.from("role_invitations").update({ status: "CANCELLED" }).eq("id", id).eq("status", "PENDING");
  if (error) return { error: error.message };
  revalidatePath("/quan-tri/nguoi-dung");
  return { ok: true };
}
