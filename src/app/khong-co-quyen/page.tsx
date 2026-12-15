import { getT } from "@/i18n/server";

export default async function Page() {
  const { t } = await getT();
  return (
    <div className="card mx-auto max-w-md text-center">
      <h1 className="text-lg font-semibold">{t("adm.noAccessTitle")}</h1>
      <p className="mt-2 text-sm text-slate-600">{t("adm.noAccessText")}</p>
    </div>
  );
}
