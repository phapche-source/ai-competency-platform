import Link from "next/link";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn, whenVn } from "@/lib/when";
import { Badge } from "../../ui";
import { DATA_VIEW } from "../shared";
import { PrintButton } from "./print";

type Cert = { id: string; code: string; description: string; basis: string | null; days: number | null; cutoff: string; run_at: string; count: number; held: number | null; method: string; hash: string; by: string | null; note: string | null; ids: string[] | null; approved_by: string | null; approved_at: string | null; hash_ok: boolean };

/** The record of one deletion, made to be printed or saved as PDF. */
export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await requireRole(DATA_VIEW);
  const [{ id = "" }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_purge_certificate", { p_id: UUID.test(id) ? id : null });
  if (error || !data) return <p className="card text-red-700">{error ? rpcError(t, error) : t("sx.none")}</p>;
  const c = data as Cert;
  const rows: [string, string][] = [
    [t("sx.rtWhat"), `${c.code}. ${c.description}`], [t("sx.rtBasis"), c.basis ?? "–"], [t("sx.rtKeep"), c.days ? t("sx.days", { n: c.days }) : "–"], [t("sx.crCutoff"), dayVn(c.cutoff, locale)],
    [t("sx.crRunAt"), whenVn(c.run_at, locale)], [t("sx.rtRecords"), String(c.count)], [t("sx.crHeld"), String(c.held ?? 0)], [t("sx.rtMethod"), c.method], [t("sx.crBy"), c.by ?? t("sx.system")],
    [t("sx.crApproved"), c.approved_by ? `${c.approved_by}, ${whenVn(c.approved_at, locale)}` : "–"], [t("sx.crHash"), c.hash],
  ];
  return (
    <div className="space-y-4">
      <div className="flex gap-3 print:hidden"><Link className="btn-ghost" href="/quan-tri/du-lieu/luu-tru">{t("common.back")}</Link><PrintButton label={t("sx.crPrint")} /></div>
      <article className="card space-y-4 text-sm">
        <h1 className="text-xl font-bold">{t("sx.crTitle")}</h1>
        <table className="tbl"><tbody>{rows.map(([k, v]) => <tr key={k}><th className="w-56 !border-slate-100 align-top">{k}</th><td className="break-all">{v}</td></tr>)}</tbody></table>
        <p><Badge tone={c.hash_ok ? "green" : "red"}>{t(c.hash_ok ? "sx.crOk" : "sx.crBad")}</Badge></p>
        {c.ids && c.ids.length > 0 && <details><summary className="cursor-pointer">{t("sx.crIds", { n: c.ids.length })}</summary><p className="mt-2 break-all font-mono text-xs">{c.ids.join(", ")}</p></details>}
      </article>
    </div>
  );
}
