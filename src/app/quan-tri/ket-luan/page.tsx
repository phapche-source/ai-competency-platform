import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { SignButton } from "./sign-button";

type Row = {
  session_id: string; candidate_name?: string | null; population?: string | null; level: string; test_only?: boolean;
  final_score: number | null; max_score: number | null; percent: number | null; pass_threshold_pct: number | null;
  critical_failure: boolean | null; proposed_level: string | null; signatures?: { name?: string | null; signed_at: string }[] | number | null;
};

export default async function Decisions() {
  await requireRole(["EXAM_BOARD", "PRODUCT_OWNER", "EXAM_OPS"]);
  const { t } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_decision_queue");
  const rows = (data as Row[] | null) ?? [];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("adm.dcTitle")}</h1>
      <p className="text-sm text-slate-600">{t("adm.dcLead")}</p>
      {error ? <p className="card text-amber-800">{/does not exist|could not find/i.test(error.message) ? t("adm.rtNotReady") : error.message}</p>
        : !rows.length ? <p className="card text-slate-600">{t("adm.dcEmpty")}</p> : (
        <table className="tbl">
          <thead><tr>
            <th>{t("adm.usUser")}</th><th>{t("adm.level")}</th><th>{t("adm.dcScore")}</th><th>{t("adm.dcThreshold")}</th>
            <th>{t("adm.dcProposed")}</th><th>{t("adm.dcSigned")}</th><th />
          </tr></thead>
          <tbody>
            {rows.map((r) => {
              const signed = Array.isArray(r.signatures) ? r.signatures.length : Number(r.signatures ?? 0);
              const pass = !r.critical_failure && r.percent != null && r.pass_threshold_pct != null && Number(r.percent) >= Number(r.pass_threshold_pct);
              return (
                <tr key={r.session_id}>
                  <td>{r.candidate_name ?? "—"}<div className="text-xs text-slate-400">{r.population}{r.test_only ? " · test" : ""}</div></td>
                  <td>{r.level}</td>
                  <td>{r.final_score ?? "—"}/{r.max_score ?? "—"} <span className="text-xs text-slate-500">({r.percent != null ? `${Math.round(Number(r.percent))}%` : "—"})</span></td>
                  <td>{r.pass_threshold_pct != null ? `${r.pass_threshold_pct}%` : "—"}</td>
                  <td className={pass ? "font-semibold text-emerald-700" : "text-red-700"}>
                    {r.critical_failure ? t("adm.dcCriticalFail") : pass ? r.proposed_level ?? r.level : t("adm.dcFail")}
                  </td>
                  <td>{signed}/2</td>
                  <td>{signed < 2 && <SignButton sessionId={r.session_id} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
