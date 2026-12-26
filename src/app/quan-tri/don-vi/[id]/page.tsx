import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge } from "@/components/fields";
import { Contracts, OrgProfileForm, PeoplePanel, Quotas } from "@/components/partner/org-forms";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { setOrgActiveAction } from "@/lib/partner/actions";
import type { Campus, Contract, Org, People, Quota } from "@/lib/partner/types";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";
import { PARTNER_ROLES } from "../shared";

type Detail = People & { org: Org; notes: string | null; contracts: Contract[]; quotas: Quota[]; campuses: Campus[]; centers: { id: string; name: string; is_active: boolean }[]; cohorts: number; bookings: number };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(PARTNER_ROLES);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t }, { data: d, error }] = await Promise.all([getT(), rpc<Detail>("app_partner_admin", { p_org: id })]);
  if (error) return <p className="card text-red-700">{error}</p>;
  if (!d) notFound();
  const mayContract = hasAnyRole(user, ["PRODUCT_OWNER", "TECH_LEAD"]);
  return (
    <div className="space-y-5">
      <Link href="/quan-tri/don-vi" className="text-sm text-[var(--brand)]">← {t("pt.admOrgs")}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{d.org.name}</h1>
        <Badge tone={d.org.is_active ? "good" : "bad"}>{t(d.org.is_active ? "pt.active" : "pt.inactive")}</Badge>
        <span className="text-sm text-slate-500">{d.org.code} · {t("pt.bookings", { n: d.bookings })}</span>
        <ActionForm action={setOrgActiveAction} submit={t(d.org.is_active ? "pt.lock" : "pt.unlock")} ghost className="ml-auto">
          <input type="hidden" name="id" value={d.org.id} /><input type="hidden" name="active" value={d.org.is_active ? "0" : "1"} />
        </ActionForm>
      </div>
      <Contracts org={d.org.id} rows={d.contracts} editable={mayContract} />
      <Quotas org={d.org.id} rows={d.quotas} editable={mayContract} />
      <PeoplePanel org={d.org.id} people={d} area="admin" canEdit />
      <section className="card space-y-2 text-sm">
        <h2 className="font-semibold">{t("pt.campuses")}</h2>
        {!d.campuses.length && <p className="text-slate-500">{t("pt.none")}</p>}
        {d.campuses.map((c) => <p key={c.id}><b>{c.name}</b> · {c.address}</p>)}
        <h2 className="pt-3 font-semibold">{t("pt.centers")}</h2>
        {!d.centers.length && <p className="text-slate-500">{t("pt.none")}</p>}
        {d.centers.map((c) => <p key={c.id}><Link className="text-[var(--brand)] hover:underline" href={`/quan-tri/diem-thi/${c.id}`}>{c.name}</Link> <Badge tone={c.is_active ? "good" : "warn"}>{t(c.is_active ? "pt.cOpen" : "pt.cClosed")}</Badge></p>)}
      </section>
      <section className="card space-y-4"><h2 className="font-semibold">{t("pt.navProfile")}</h2><OrgProfileForm org={d.org} area="admin" notes={d.notes} /></section>
    </div>
  );
}
