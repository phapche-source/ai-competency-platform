import { CenterList } from "@/components/partner/center-list";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { PARTNER_ROLES } from "../don-vi/shared";

export default async function Page() {
  await requireRole(PARTNER_ROLES);
  const { t } = await getT();
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("pt.cListTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("pt.cListLead")}</p></div>
      <CenterList base="/quan-tri/diem-thi" />
    </div>
  );
}
