import Link from "next/link";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { loadSchedule } from "@/lib/booking/server";
import { centerText, formatExamDate } from "@/lib/booking/types";
import { createUserClient } from "@/lib/supabase/server";
import { ImportRoster, OrgForm } from "./import-roster";
import { PARTNER_ROLES } from "./shared";

export async function generateMetadata() {
  return { title: `${(await getT()).t("ops.nav")} · V-THRIVE` };
}

export default async function Page() {
  await requireRole(PARTNER_ROLES);
  const [{ t, locale }, supabase, { slots }] = await Promise.all([getT(), createUserClient(), loadSchedule()]);
  const { data, error } = await supabase.rpc("aivac_admin_partner_orgs");
  const orgs = ((data as { id: string; code: string; name: string; is_active: boolean }[] | null) ?? []).filter((o) => o.is_active);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("ops.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("ops.lead")}</p>
        <Link className="mt-2 inline-block text-sm text-[var(--brand)] underline" href="/quan-tri/don-vi/dong-y">{t("gc.title")}</Link>
      </div>
      {error && <p className="card text-red-700">{error.message}</p>}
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
