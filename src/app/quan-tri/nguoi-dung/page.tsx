import { hasAnyRole, requireRole } from "@/lib/auth";
import { ROLE_ADMINS } from "@/lib/roles";
import { createUserClient } from "@/lib/supabase/server";
import { InviteForm, RoleMatrix } from "./role-matrix";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: `${(await getT()).t("adm.usTitle")} · V-THRIVE` };
}

export default async function UsersPage() {
  const me = await requireRole([...ROLE_ADMINS, "DPO"]);
  const supabase = await createUserClient();
  const { t } = await getT();
  const [{ data: users, error }, { data: ra }, { data: roles }, { data: inv }] = await Promise.all([
    supabase.from("users").select("id,email,display_name,status").order("email"),
    supabase.from("role_assignments").select("user_id,role_id,status,scope_type,effective_to").eq("status", "ACTIVE"),
    supabase.from("roles").select("id,code"),
    supabase.from("role_invitations").select("id,email,role_codes,ban_label,status,created_at").order("created_at", { ascending: false }).limit(100),
  ]);
  const codeById = new Map((roles ?? []).map((r) => [r.id, r.code]));
  const now = Date.now();
  const byUser = new Map<string, string[]>();
  for (const a of ra ?? []) {
    if (a.effective_to && new Date(a.effective_to).getTime() < now) continue;
    const c = codeById.get(a.role_id); if (!c) continue;
    byUser.set(a.user_id, [...(byUser.get(a.user_id) ?? []), c]);
  }
  const canEdit = hasAnyRole(me, ROLE_ADMINS);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("adm.usTitle")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("adm.usLead")}</p>
      </div>
      {error && <p className="card text-red-700">{error.message}</p>}
      <RoleMatrix canEdit={canEdit} users={(users ?? []).map((u) => ({ id: u.id, email: u.email, name: u.display_name, roles: byUser.get(u.id) ?? [], locked: u.status === "SUSPENDED", self: u.id === me.id }))} />
      {canEdit && <InviteForm invites={(inv ?? []).map((i) => ({ id: i.id, email: i.email, roles: i.role_codes ?? [], label: i.ban_label, status: i.status, created_at: i.created_at }))} />}
    </div>
  );
}
