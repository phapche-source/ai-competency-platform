import { dateLocale, type MessageKey } from "@/i18n/config";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";

type Row = { assignment_id: string; pass_number: number; level: string; task_code: string | null; kind?: "TASK" | "FREE_RESPONSE"; seq?: number | null; component_type?: string | null; submitted_at: string | null; status: string; test_only?: boolean; has_draft?: boolean; returned_reason?: string | null };

export default async function RaterQueue() {
  await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const { t } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_rater_queue");
  const rows = (data as Row[] | null) ?? [];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("adm.rtTitle")}</h1>
      <p className="text-sm text-slate-600">{t("adm.rtLead")} <Link className="text-[var(--brand)] underline" href="/quan-tri/cham-thi/hieu-chuan">{t("mr.mine")}</Link></p>
      {error ? <p className="card text-amber-800">{/does not exist|could not find/i.test(error.message) ? t("adm.rtNotReady") : error.message}</p>
        : !rows.length ? <p className="card text-slate-600">{t("adm.rtEmpty")}</p> : (
        <>
          <Papers rows={rows.filter((r) => r.status !== "COMPLETED")} heading="mk.open" />
          <Papers rows={rows.filter((r) => r.status === "COMPLETED").reverse()} heading="mk.finished" />
        </>
      )}
    </div>
  );
}

async function Papers({ rows, heading }: { rows: Row[]; heading: "mk.open" | "mk.finished" }) {
  if (!rows.length) return null;
  const { t, locale } = await getT();
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{t(heading, { n: rows.length })}</h2>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("adm.rtTask")}</th><th>{t("adm.level")}</th><th>{t("adm.rtPass")}</th><th>{t("adm.rtSubmitted")}</th><th>{t("adm.status")}</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => {
              const done = r.status === "COMPLETED";
              return (
                <tr key={r.assignment_id}>
                  <td>
                    {r.kind === "FREE_RESPONSE" ? <span className="badge">{t("adm.rtFree")}</span>
                      : <><span className="font-mono text-xs">{r.task_code ?? "—"}</span>{r.seq ? <span className="ml-1 text-xs text-slate-500">· {t("prac.taskN", { n: r.seq })}</span> : null}</>}
                    {r.test_only && <span className="ml-1 text-xs text-amber-700">· test</span>}
                    {r.returned_reason && <p className="mt-1 max-w-md text-xs text-red-700">{r.returned_reason}</p>}
                  </td>
                  <td>{r.level}</td><td>{r.pass_number}</td>
                  <td>{r.submitted_at ? new Date(r.submitted_at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "—"}</td>
                  <td className="space-x-1">
                    {r.returned_reason ? <span className="badge !bg-red-100 !text-red-800">{t("mk.returned")}</span> : <span className="badge">{t(`mk.st.${r.status}` as MessageKey)}</span>}
                    {r.has_draft && <span className="badge !bg-amber-100 !text-amber-800">{t("mk.hasDraft")}</span>}
                  </td>
                  <td><Link className={`${done ? "btn-ghost" : "btn"} !px-3 !py-1 text-xs`} href={`/quan-tri/cham-thi/${r.assignment_id}`}>{t(done ? "mk.view" : "adm.rtOpen")}</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
