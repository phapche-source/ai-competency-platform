import { hasAnyRole, requireRole } from "@/lib/auth";
import { ROLE_ADMINS } from "@/lib/roles";
import { createUserClient } from "@/lib/supabase/server";
import { InviteForm, RoleMatrix } from "./role-matrix";
import { Pager, PAGE_SIZE, pageNumber } from "../pager";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: `${(await getT()).t("adm.usTitle")} · V-THRIVE` };
}

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; v?: string; p?: string }> }) {
  const me = await requireRole([...ROLE_ADMINS, "DPO"]);
  const sp = await searchParams;
  // Commas, brackets and wildcards have a meaning in the filter below.
  const search = (sp.q ?? "").replace(/[,()"\\%*]/g, " ").trim().slice(0, 80);
  // Hundreds of candidates and a handful of staff share this list, so it opens on the people who hold a role.
  const everyone = sp.v === "all" || !!search;
  const supabase = await createUserClient();
  const { t } = await getT();
  const [{ data: ra }, { data: roles }, { data: inv }] = await Promise.all([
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
  const list = (count: boolean) => {
    let q = supabase.from("users").select("id,email,display_name,status", count ? { count: "exact", head: true } : undefined);
    if (!everyone) q = q.in("id", [...byUser.keys()]);
    if (search) q = q.or(`email.ilike.%${search}%,display_name.ilike.%${search}%`);
    return q;
  };
  const { count } = await list(true);
  const page = pageNumber(sp.p, count ?? 0);
  const { data: users, error } = await list(false).order("email").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const canEdit = hasAnyRole(me, ROLE_ADMINS);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("adm.usTitle")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("adm.usLead")}</p>
      </div>
      <form method="get" className="card flex flex-wrap items-end gap-3 text-sm">
        <label className="grow">{t("adm.usSearch")}<input name="q" defaultValue={search} className="input mt-1 block w-full" /></label>
        <label>{t("adm.usShow")}
          <select name="v" defaultValue={everyone ? "all" : ""} className="input mt-1 block">
            <option value="">{t("adm.usStaff")}</option><option value="all">{t("adm.usAll")}</option>
          </select>
        </label>
        <button className="btn">{t("sum.filter")}</button>
      </form>
      {error && <p className="card text-red-700">{error.message}</p>}
      <RoleMatrix key={`${page}|${search}|${everyone}`} canEdit={canEdit} users={(users ?? []).map((u) => ({ id: u.id, email: u.email, name: u.display_name, roles: byUser.get(u.id) ?? [], locked: u.status === "SUSPENDED", self: u.id === me.id }))} />
      <Pager page={page} total={count ?? 0} query={{ q: search, v: everyone ? "all" : undefined }} />
      {canEdit && <InviteForm invites={(inv ?? []).map((i) => ({ id: i.id, email: i.email, roles: i.role_codes ?? [], label: i.ban_label, status: i.status, created_at: i.created_at }))} />}
    </div>
  );
}
