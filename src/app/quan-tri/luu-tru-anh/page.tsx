import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { readRpc } from "@/lib/admin-rpc";
import { dateLocale } from "@/i18n/config";
import { PurgeButton, PurgePhotosButton } from "./purge";

type Expired = { id: string; candidate_code: string; doc_folder: string; exam_date: string };

export default async function Page() {
  await requireRole(["DPO", "PRODUCT_OWNER"]);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_docs_expired", { p_months: 12 });
  const photos = await readRpc<{ days: number | null; kept: number; oldest: string | null; due: number }>("app_proctor_photos_due", { p_limit: 1 });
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
      <div className="card space-y-3 text-sm">
        <h2 className="text-base font-semibold">{t("ew.phTitle")}</h2>
        {photos.error !== undefined ? <p className="text-red-700">{photos.error}</p> : (
          <>
            <p>{t("ew.phKept", { n: photos.data.kept, date: photos.data.oldest ? new Date(photos.data.oldest).toLocaleDateString(dateLocale(locale)) : "" })}</p>
            {photos.data.days == null ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{t("ew.phOff")}</p> : <p>{t("ew.phDue", { days: photos.data.days, n: photos.data.due })}</p>}
            {photos.data.days != null && photos.data.due > 0 && <PurgePhotosButton />}
          </>
        )}
      </div>
    </div>
  );
}
