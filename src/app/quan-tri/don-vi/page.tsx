import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { loadSchedule } from "@/lib/booking/server";
import { centerText, formatExamDate } from "@/lib/booking/types";
import Link from "next/link";
import { Badge, vnDate } from "@/components/fields";
import type { MessageKey } from "@/i18n/config";
import { rpc } from "@/lib/rpc";
import { Applications, type Application } from "./applications";
import { ImportRoster, OrgForm } from "./import-roster";
import { PARTNER_ROLES } from "./shared";

type OrgRow = {
  id: string; code: string; name: string; org_type: string | null; is_active: boolean; province_name: string | null; frameworks: string[]; contract_end: string | null; members: number; bookings: number;
};

export async function generateMetadata() {
  return { title: `${(await getT()).t("ops.nav")} · V-THRIVE` };
}

export default async function Page() {
  await requireRole(PARTNER_ROLES);
  const [{ t, locale }, { data, error }, { slots }] = await Promise.all([getT(), rpc<{ orgs: OrgRow[]; applications: Application[] }>("app_partner_admin"), loadSchedule()]);
  const all = data?.orgs ?? [];
  const orgs = all.filter((o) => o.is_active);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("ops.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("ops.lead")}</p>
      </div>
      {error && <p className="card text-red-700">{error}</p>}
      <Applications rows={data?.applications ?? []} />
      <section className="card overflow-x-auto">
        <h2 className="mb-3 font-semibold">{t("pt.admList")}</h2>
        {!all.length && <p className="text-sm text-slate-500">{t("pt.none")}</p>}
        <ul className="divide-y divide-slate-100 text-sm">
          {all.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <Link href={`/quan-tri/don-vi/${o.id}`} className="font-semibold text-[var(--brand)] hover:underline">{o.name}</Link>
              <span className="text-slate-500">{[o.code, o.org_type && t(`pt.t${o.org_type}` as MessageKey), o.province_name].filter(Boolean).join(" · ")}</span>
              {!o.is_active && <Badge tone="bad">{t("pt.inactive")}</Badge>}
              <Badge tone={o.frameworks.length ? "good" : "warn"}>{o.frameworks.length ? `${o.frameworks.join(", ")} · ${t("pt.contractTo", { date: vnDate(o.contract_end) })}` : t("pt.noContract")}</Badge>
              <span className="ml-auto text-slate-500">{t("pt.members", { n: o.members })} · {t("pt.bookings", { n: o.bookings })}</span>
            </li>
          ))}
        </ul>
      </section>
      <OrgForm open={!orgs.length} />
      <ImportRoster
        orgs={orgs.map((o) => ({ id: o.id, label: `${o.code} · ${o.name}` }))}
        slots={slots.map((s) => ({
          id: s.id, remaining: s.remaining,
          label: `${formatExamDate(s.exam_date, locale)} ${s.start_time} · ${centerText(s.center_code, s.center_name, s.center_address, locale).name} · ${t("ops.slotLeft", { n: s.remaining })}`,
        }))}
      />
    </div>
  );
}
