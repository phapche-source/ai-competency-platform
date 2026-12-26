import { getT } from "@/i18n/server";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { ReportForm } from "../bao-mat/su-co/report-form";
import { PageHead } from "../ui";

/** Every staff member can report an incident here; the register itself is for the security roles. */
export default async function Page() {
  await requireRole(STAFF_ROLES);
  const { t } = await getT();
  return <div className="space-y-5"><PageHead title={t("sx.icReport")} lead={t("sx.icReportLead")} /><section className="card text-sm"><ReportForm /></section></div>;
}
