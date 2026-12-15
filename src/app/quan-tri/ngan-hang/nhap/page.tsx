import { requireRole, BANK_EDITORS } from "@/lib/auth";
import { ImportForm } from "./import-form";
import { getT } from "@/i18n/server";

export default async function Page() {
  await requireRole(BANK_EDITORS);
  const { t } = await getT();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("adm.impTitle")}</h1>
      <p className="text-sm text-slate-600">{t("adm.impLead")}</p>
      <ImportForm />
    </div>
  );
}
