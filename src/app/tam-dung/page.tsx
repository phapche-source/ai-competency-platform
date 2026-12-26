import Link from "next/link";
import { getT } from "@/i18n/server";
import { publicClient } from "@/lib/supabase/public";
import { whenVn } from "@/lib/when";

/** Shown in place of a part of the site that staff switched off. The middleware sends people here. */
export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const [{ p }, { t, locale }] = await Promise.all([searchParams, getT()]);
  const { data } = await publicClient().rpc("app_module_blocks");
  const b = (data as { path: string; status: string; vi: string | null; en: string | null; back_at: string | null }[] | null)?.find((x) => x.path === p);
  return (
    <div className="card mx-auto max-w-xl space-y-3 text-center">
      <h1 className="text-2xl font-bold">{t(b?.status === "OFF" ? "nt.offTitle" : "nt.pauseTitle")}</h1>
      <p className="text-slate-600">{(locale === "vi" ? b?.vi : b?.en ?? b?.vi) ?? t("nt.pauseLead")}</p>
      {b?.back_at && <p>{t("nt.backAt", { date: whenVn(b.back_at, locale) })}</p>}
      <Link className="btn-ghost" href="/">{t("common.home")}</Link>
    </div>
  );
}
