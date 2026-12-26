import Link from "next/link";
import { Badge } from "@/components/fields";
import { getT } from "@/i18n/server";
import { requirePartner } from "@/lib/partner/me";
import { rpc } from "@/lib/rpc";
import { CohortForm, type Cohort } from "./cohort-form";

export default async function Page() {
  const [me, { t }, { data, error }] = await Promise.all([requirePartner(), getT(), rpc<Cohort[]>("app_partner_cohorts")]);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t("pt.clTitle")}</h1>
      {error && <p className="card text-red-700">{error}</p>}
      <details className="card" open={!data?.length}><summary className="cursor-pointer font-semibold">{t("pt.clNew")}</summary><CohortForm campuses={me.campuses} /></details>
      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((c) => (
          <Link key={c.id} href={`/doi-tac/lop/${c.id}`} className={`card lift block text-sm ${c.is_active ? "" : "opacity-60"}`}>
            <b className="text-base text-[var(--navy)]">{c.name}</b> {c.framework_code && <Badge>{c.framework_code}</Badge>}
            <span className="mt-1 block text-slate-500">{[c.code, c.school_year, c.campus].filter(Boolean).join(" · ")}</span>
            <span className="mt-1 block font-medium">{t("pt.clMembers", { n: c.members })}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
