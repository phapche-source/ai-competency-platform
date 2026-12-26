import { CenterList } from "@/components/partner/center-list";
import { ApplyForm } from "@/components/partner/org-forms";
import { getT } from "@/i18n/server";
import { requirePartner } from "@/lib/partner/me";

export default async function Page() {
  const [me, { t }] = await Promise.all([requirePartner(), getT()]);
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("pt.cListTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("pt.cListLead")}</p></div>
      <CenterList base="/doi-tac/diem-thi" />
      {me.isAdmin && <details className="card"><summary className="cursor-pointer font-semibold text-[var(--brand)]">{t("pt.applyCenter")}</summary><div className="mt-4"><ApplyForm kind="EXAM_CENTER" /></div></details>}
    </div>
  );
}
