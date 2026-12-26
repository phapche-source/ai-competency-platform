import { getT } from "@/i18n/server";

export default async function Loading() {
  const { t } = await getT();
  return (
    <div className="space-y-4" role="status" aria-label={t("sys.loading")}>
      <div className="skeleton h-8 w-1/2" />
      <div className="grid gap-3 sm:grid-cols-3"><div className="skeleton h-20" /><div className="skeleton h-20" /><div className="skeleton h-20" /></div>
      <div className="skeleton h-64" />
    </div>
  );
}
