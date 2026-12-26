import { Field } from "@/components/fields";
import { ReportPage } from "@/components/report/parts";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { Lineage } from "@/lib/report/types";
import { rpc } from "@/lib/rpc";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const [{ t }, found] = await Promise.all([getT(), q ? rpc<Lineage>("app_rpt_lineage", { p_query: q }) : null]);
  const show = (v: string | number | boolean) => (v === true ? t("rpt.yes") : v === false ? t("rpt.no") : String(v));
  const steps = found?.data?.steps ?? [];
  return (
    <ReportPage href="/quan-tri/bao-cao/nguon-goc" lead={t("rpt.lineLead")}>
      <form method="get" className="card flex flex-wrap items-end gap-3"><Field name="q" required label={t("rpt.lineCode")} defaultValue={q} /><button className="btn">{t("rpt.lineFind")}</button></form>
      {found?.error && <p className="card text-sm text-red-700">{found.error}</p>}
      {found && !found.error && !steps.length && <p className="card text-sm text-slate-600">{t("rpt.lineNone")}</p>}
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s.key} className="card">
            <h2 className="font-semibold">{i + 1}. {t(`rpt.s${s.key}` as MessageKey)}{s.at && <span className="ml-2 text-sm font-normal text-slate-500">{new Date(s.at).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" })}</span>}</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {Object.entries(s.facts ?? {}).filter(([, v]) => v !== null && v !== "").map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-slate-500">{t(`rpt.f.${k}` as MessageKey)}</dt><dd className="break-words">{show(v!)}</dd></div>)}
            </dl>
          </li>
        ))}
      </ol>
    </ReportPage>
  );
}
