import { hasAnyRole, requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { SignButton } from "./sign-button";

type Final = {
  state?: string | null; percent?: number | null; pass_threshold_pct?: number | null; critical_failure?: boolean | null; proposed_level?: string | null;
  points?: number | null; total_marks?: number | null; marks_status?: string | null; missing_task_slots?: number | null;
  part1?: { points?: number | null; marks?: number | null } | null;
  tasks?: { seq: number; marks?: number | null; points?: number | null; state?: string | null }[] | null;
};
const r1 = (n: unknown) => Math.round(Number(n) * 10) / 10;
type Row = {
  session_id: string; session_code?: string | null; candidate_name?: string | null; population?: string | null; level: string; test_only?: boolean;
  fingerprint?: string | null; stale_signatures?: number | null;
  final: Final | null; decided?: boolean | null; signatures?: { signer?: string; name?: string | null; signed_at: string }[] | null;
};

export default async function Decisions() {
  const user = await requireRole(["EXAM_BOARD", "PRODUCT_OWNER"]);
  const canSign = hasAnyRole(user, ["EXAM_BOARD"]);
  const { t } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_decision_queue");
  const rows = (data as Row[] | null) ?? [];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("adm.dcTitle")}</h1>
      <p className="text-sm text-slate-600">{t("adm.dcLead")}</p>
      {!canSign && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">{t("ops.dcViewOnly")}</p>}
      {error ? <p className="card text-amber-800">{/does not exist|could not find/i.test(error.message) ? t("adm.rtNotReady") : error.message}</p>
        : !rows.length ? <p className="card text-slate-600">{t("adm.dcEmpty")}</p> : (
        <table className="tbl">
          <thead><tr>
            <th>{t("adm.usUser")}</th><th>{t("adm.level")}</th><th>{t("adm.dcScore")}</th><th>{t("adm.dcThreshold")}</th>
            <th>{t("adm.dcProposed")}</th><th>{t("adm.dcSigned")}</th><th />
          </tr></thead>
          <tbody>
            {rows.map((r) => {
              const f = r.final ?? {};
              const signed = r.signatures?.length ?? 0;
              const ready = f.state === "FINAL";
              const incomplete = (f.missing_task_slots ?? 0) > 0;
              const pass = !!f.proposed_level; // decided by the database; never re-derived here
              const mine = r.signatures?.some((x) => x.signer === user.id);
              return (
                <tr key={r.session_id}>
                  <td>{r.candidate_name ?? "—"}<div className="text-xs text-slate-400">{r.session_code}{r.population ? ` · ${r.population}` : ""}{r.test_only ? " · test" : ""}</div></td>
                  <td>{r.level}</td>
                  <td>
                    {f.percent != null ? `${Math.round(Number(f.percent))}%` : "—"}
                    {f.total_marks ? <div className="text-xs text-slate-500">{t("adm.dcPoints", { p: f.points != null ? r1(f.points) : "—", m: r1(f.total_marks) })}</div> : null}
                    {f.part1?.marks ? <div className="text-xs text-slate-500">{t("adm.dcPart1", { p: f.part1.points != null ? r1(f.part1.points) : "—", m: r1(f.part1.marks) })}</div> : null}
                    {f.tasks?.length ? <div className="text-xs text-slate-500">{f.tasks.map((x) => `${t("prac.taskN", { n: x.seq })}: ${x.points != null ? r1(x.points) : "…"}/${x.marks ?? "?"}`).join(" · ")}</div> : null}
                    {f.marks_status === "PENDING_USAII" && <div className="text-xs text-amber-700">{t("adm.dcMarksPending")}</div>}
                    {f.missing_task_slots ? <div className="text-xs text-red-700">{t("adm.dcMissing", { n: f.missing_task_slots })}</div> : null}
                  </td>
                  <td>{f.pass_threshold_pct != null ? `${f.pass_threshold_pct}%` : "—"}</td>
                  <td className={!ready || incomplete ? "text-slate-500" : pass ? "font-semibold text-emerald-700" : "text-red-700"}>
                    {!ready && !r.decided ? t(f.state === "AWAITING_THIRD_RATER" ? "adm.dcWaitThird" : "adm.dcWaitRaters")
                      : incomplete ? t("ops.dcIncomplete") : f.critical_failure ? t("adm.dcCriticalFail") : pass ? f.proposed_level : t("adm.dcFail")}
                  </td>
                  <td title={r.signatures?.map((x) => x.name ?? x.signer).join(", ")}>{signed}/2{!r.decided && !!r.stale_signatures && <div className="max-w-48 text-xs text-amber-700">{t("ops.dcStale", { n: r.stale_signatures })}</div>}</td>
                  <td>{r.decided ? <span className="text-xs text-emerald-700">{t("adm.dcDecided")}</span> : mine ? <span className="text-xs text-slate-500">{t("ops.dcYouSigned")}</span>
                    : canSign && ready && !incomplete && signed < 2 && <SignButton sessionId={r.session_id} fingerprint={r.fingerprint ?? null} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
