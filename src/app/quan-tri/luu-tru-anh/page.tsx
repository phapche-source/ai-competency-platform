import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { PurgeButton } from "./purge";

type Expired = { id: string; candidate_code: string; doc_folder: string; exam_date: string };

export default async function Page() {
  await requireRole(["DPO", "PRODUCT_OWNER"]);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_docs_expired", { p_months: 12 });
  const rows = (data as Expired[] | null) ?? [];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("ret.title")}</h1>
      <p className="text-sm text-slate-600">{t("ret.lead")}</p>
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      <div className="card space-y-3">
        <p className="text-sm">{t("ret.count", { n: rows.length })}</p>
        {rows.length > 0 && (
          <table className="tbl"><thead><tr><th>{t("ret.code")}</th><th>{t("ret.folder")}</th><th>{t("ret.examDate")}</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.id}><td className="font-mono">{r.candidate_code}</td><td className="font-mono text-xs">{r.doc_folder}</td><td>{r.exam_date}</td></tr>)}</tbody></table>
        )}
        {rows.length > 0 && <PurgeButton />}
      </div>
    </div>
  );
}
