import { PeriodForm, SchoolView } from "@/components/report/parts";
import { getT } from "@/i18n/server";
import { requirePartner } from "@/lib/partner/me";
import { period, type PeriodQuery } from "@/lib/report/period";
import type { SchoolReport } from "@/lib/report/types";
import { rpc } from "@/lib/rpc";

/** The database takes the organisation from the signed-in person's membership. */
export default async function Page({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  await requirePartner();
  const p = period(await searchParams);
  const [{ t }, { data, error }] = await Promise.all([getT(), rpc<SchoolReport>("app_rpt_school", { p_from: p.from, p_to: p.to })]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t("pt.navReport")}</h1><a className="btn-ghost" href={`/doi-tac/bao-cao/pdf?from=${p.from}&to=${p.to}`}>{t("rpt.pdf")}</a></div>
      <PeriodForm p={p} trial={false} />
      {error && <p className="card text-sm text-red-700">{error}</p>}
      {data && <SchoolView r={data} />}
    </div>
  );
}
