import Link from "next/link";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <div className="card mx-auto max-w-lg space-y-3 text-center">
      <h1 className="text-xl font-bold">{t("sys.notFoundTitle")}</h1>
      <p className="text-slate-600">{t("sys.notFoundText")}</p>
      <Link className="btn mx-auto" href="/">{t("sys.home")}</Link>
    </div>
  );
}
