import { ApplyForm, OrgProfileForm } from "@/components/partner/org-forms";
import { Badge } from "@/components/fields";
import { getT } from "@/i18n/server";
import { requirePartner } from "@/lib/partner/me";

export default async function Page() {
  const [me, { t }] = await Promise.all([requirePartner(), getT()]);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t("pt.navProfile")}</h1>
      <section className="card">
        {me.isAdmin ? <OrgProfileForm org={me.org} area="portal" /> : <p className="text-sm text-slate-600">{[me.org.address, me.org.contact_email, me.org.contact_phone].filter(Boolean).join(" · ") || t("pt.none")}</p>}
      </section>
      <section className="card space-y-2 text-sm">
        <h2 className="font-semibold">{t("pt.campuses")}</h2>
        {!me.campuses.length && <p className="text-slate-500">{t("pt.none")}</p>}
        {me.campuses.map((c) => <p key={c.id}><b>{c.name}</b> · {c.address} {!c.is_active && <Badge>{t("pt.inactive")}</Badge>}</p>)}
        {me.isAdmin && <details className="rounded-lg border border-dashed border-slate-300 p-3"><summary className="cursor-pointer font-semibold text-[var(--brand)]">{t("pt.applyCampus")}</summary><div className="mt-3"><ApplyForm kind="CAMPUS" /></div></details>}
      </section>
    </div>
  );
}
