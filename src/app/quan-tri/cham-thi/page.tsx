import { dateLocale } from "@/i18n/config";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";

type Row = { assignment_id: string; pass_number: number; level: string; task_code: string | null; kind?: "TASK" | "FREE_RESPONSE"; seq?: number | null; component_type?: string | null; submitted_at: string | null; status: string; test_only?: boolean };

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
                <td>
                  {r.kind === "FREE_RESPONSE" ? <span className="badge">{t("adm.rtFree")}</span>
                    : <><span className="font-mono text-xs">{r.task_code ?? "—"}</span>{r.seq ? <span className="ml-1 text-xs text-slate-500">· {t("prac.taskN", { n: r.seq })}</span> : null}</>}
                  {r.test_only && <span className="ml-1 text-xs text-amber-700">· test</span>}
                </td><td>{r.level}</td><td>{r.pass_number}</td>
                <td>{r.submitted_at ? new Date(r.submitted_at).toLocaleString(dateLocale(locale)) : "—"}</td>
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
