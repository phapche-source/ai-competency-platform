import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { requireRole } from "@/lib/auth";
import { addDays, vnToday } from "@/lib/booking/types";
import { DATASET_COLUMNS } from "@/lib/integration/datasets";
import { createUserClient } from "@/lib/supabase/server";
import { PageHead } from "../../ui";
import { API_VIEW, DATASETS, type Org } from "../shared";

export default async function Page() {
  await requireRole(API_VIEW);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data } = await supabase.rpc("app_api_overview");
  const orgs = (data as { orgs: Org[] } | null)?.orgs ?? [];
  return (
    <div className="space-y-6">
      <PageHead title={t("ig.dsTitle")} lead={t("ig.dsLead")} />
      <form action="/quan-tri/tich-hop/du-lieu/csv" className="card grid items-end gap-3 text-sm sm:grid-cols-2">
        <label>{t("ig.dsSet")}<select name="bo" className="input mt-1">{DATASETS.map((d) => <option key={d} value={d}>{t(`ig.ds.${d}` as MessageKey)}</option>)}</select></label>
        <label>{t("ig.org")}<select name="org" defaultValue="" className="input mt-1"><option value="">{t("ig.hookAll")}</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
        <label>{t("lg.from")}<input type="date" name="from" required defaultValue={addDays(vnToday(), -365)} className="input mt-1" /></label>
        <label>{t("lg.to")}<input type="date" name="to" required defaultValue={vnToday()} className="input mt-1" /></label>
        <div><button className="btn">{t("sx.export")}</button></div>
      </form>
      <section className="card space-y-4 text-sm">
        <h2 className="text-lg font-semibold">{t("ig.dsSpec")}</h2>
        <p className="text-slate-600">{t("ig.dsRules")}</p>
        {DATASETS.map((d) => <div key={d}><h3 className="font-semibold">{t(`ig.ds.${d}` as MessageKey)} <a className="text-xs font-normal underline" href={`/quan-tri/tich-hop/du-lieu/csv?bo=${d}&mau=1`}>{t("ig.dsTemplate")}</a></h3><p className="break-words font-mono text-xs text-slate-600">{DATASET_COLUMNS[d].join(", ")}</p></div>)}
        <p>{t("ig.dsImport")} <Link className="underline" href="/quan-tri/tich-hop/hoc-vien">{t("ig.lnTab")}</Link>, <Link className="underline" href="/quan-tri/don-vi">{t("ops.nav")}</Link></p>
      </section>
    </div>
  );
}
