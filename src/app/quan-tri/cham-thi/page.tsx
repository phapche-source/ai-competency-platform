import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";

type Row = { assignment_id: string; pass_number: number; level: string; task_code: string; submitted_at: string | null; status: string };

export default async function RaterQueue() {
  await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const { t, locale } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_rater_queue");
  const rows = (data as Row[] | null) ?? [];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("adm.rtTitle")}</h1>
      <p className="text-sm text-slate-600">{t("adm.rtLead")}</p>
      {error ? <p className="card text-amber-800">{/does not exist|could not find/i.test(error.message) ? t("adm.rtNotReady") : error.message}</p>
        : !rows.length ? <p className="card text-slate-600">{t("adm.rtEmpty")}</p> : (
        <table className="tbl">
          <thead><tr><th>{t("adm.rtTask")}</th><th>{t("adm.level")}</th><th>{t("adm.rtPass")}</th><th>{t("adm.rtSubmitted")}</th><th>{t("adm.status")}</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.assignment_id}>
                <td className="font-mono text-xs">{r.task_code}</td><td>{r.level}</td><td>{r.pass_number}</td>
                <td>{r.submitted_at ? new Date(r.submitted_at).toLocaleString(locale === "en" ? "en-GB" : "vi-VN") : "—"}</td>
                <td><span className="badge">{r.status}</span></td>
                <td><Link className="btn !px-3 !py-1 text-xs" href={`/quan-tri/cham-thi/${r.assignment_id}`}>{t("adm.rtOpen")}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
