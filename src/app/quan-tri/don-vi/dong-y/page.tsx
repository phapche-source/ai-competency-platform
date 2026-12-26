import { GuardianRoster, type Pupil } from "@/components/guardian/roster";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { PageHead } from "../../ui";

/** The same list for staff, who first choose the school. */
export default async function Page({ searchParams }: { searchParams: Promise<{ org?: string }> }) {
  await requireRole(["EXAM_OPS", "PRODUCT_OWNER"]);
  const [{ org = "" }, { t }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const chosen = UUID.test(org) ? org : null;
  const [orgs, list] = await Promise.all([supabase.rpc("aivac_admin_partner_orgs"), chosen ? supabase.rpc("app_guardian_roster", { p_org: chosen }) : null]);
  const rows = (list?.data as { rows: Pupil[] } | null)?.rows ?? [];
  return (
    <div className="space-y-5">
      <PageHead title={t("gc.title")} lead={t("gc.lead")} />
      <form className="card flex flex-wrap items-end gap-3 text-sm">
        <label className="grow">{t("gc.org")}<select name="org" defaultValue={org} className="input mt-1"><option value="">{t("gc.choose")}</option>{((orgs.data as { id: string; code: string; name: string }[] | null) ?? []).map((o) => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}</select></label>
        <button className="btn">{t("gc.open")}</button>
      </form>
      {list?.error && <p className="card text-red-700">{rpcError(t, list.error)}</p>}
      {chosen && !list?.error && (rows.length ? <GuardianRoster key={chosen} org={chosen} rows={rows} /> : <p className="card text-sm">{t("gc.noPupils")}</p>)}
    </div>
  );
}
