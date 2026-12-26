import Link from "next/link";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { raterPool, ratingBoard, type BoardRow, type RaterRow } from "@/lib/exam/results";
import { ActiveToggle, AssignOne, AutoAssign, RegisterRater } from "./controls";

const VIEW = ["PRODUCT_OWNER", "CHIEF_RATER", "EXAM_OPS", "PSYCHOMETRIC_LEAD"];
const STATE_CLS: Record<string, string> = {
  UNASSIGNED: "bg-red-50 text-red-700", PARTIAL: "bg-amber-50 text-amber-800", IN_RATING: "bg-sky-50 text-sky-800",
  AWAITING_THIRD: "bg-amber-50 text-amber-800", DONE: "bg-emerald-50 text-emerald-700",
};

export default async function RatingAdmin({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const user = await requireRole(VIEW);
  const { all } = await searchParams;
  const { t, locale } = await getT();
  const canManage = hasAnyRole(user, ["PRODUCT_OWNER", "CHIEF_RATER"]);
  const canAssign = hasAnyRole(user, ["PRODUCT_OWNER", "CHIEF_RATER", "EXAM_OPS"]);
  const [pool, board] = await Promise.all([
    raterPool().then((d) => ({ d: d ?? [], e: null as string | null })).catch((e) => ({ d: [] as RaterRow[], e: String(e?.code ?? e) })),
    ratingBoard(!all).then((d) => ({ d: d ?? [], e: null as string | null })).catch((e) => ({ d: [] as BoardRow[], e: String(e?.code ?? e) })),
  ]);
  const notReady = pool.e === "NOT_READY" || board.e === "NOT_READY";
  pool.d = pool.d.filter((r) => r.email); // old placeholder rows have no account and cannot mark
  const active = pool.d.filter((r) => r.is_active);
  const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString(dateLocale(locale)) : "—");
  const counts = board.d.reduce<Record<string, number>>((a, r) => ((a[r.state] = (a[r.state] ?? 0) + 1), a), {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("rp.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("rp.lead")} <Link className="text-[var(--brand)] underline" href="/quan-tri/phan-cong/ho-so">{t("mr.files")}</Link></p>
      </div>
      {notReady && <p className="card text-amber-800">{t("rp.notReady")}</p>}

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold">{t("rp.poolTitle")} <span className="text-sm font-normal text-slate-500">· {t("rp.poolCount", { n: active.length })}</span></h2>
        {canManage && <RegisterRater />}
        {pool.e && pool.e !== "NOT_READY" ? <p className="text-sm text-red-700">{pool.e}</p>
          : !pool.d.length ? <p className="text-sm text-slate-600">{t("rp.poolEmpty")}</p> : (
          <table className="tbl">
            <thead><tr><th>{t("rp.code")}</th><th>{t("rp.person")}</th><th>{t("rp.type")}</th><th>{t("rp.load")}</th><th>{t("adm.status")}</th><th /></tr></thead>
            <tbody>
              {pool.d.map((r) => (
                <tr key={r.rater_id} className={r.is_active ? "" : "opacity-60"}>
                  <td className="font-mono text-xs">{r.rater_code}</td>
                  <td>{r.display_name ?? "—"}<div className="text-xs text-slate-500">{r.email ?? t("rp.noUser")}</div></td>
                  <td>{t(`rp.type_${r.rater_type ?? "DOUBLE"}` as MessageKey)}{r.roles?.length ? <div className="text-xs text-slate-500">{r.roles.join(", ")}</div> : null}</td>
                  <td>{t("rp.loadVal", { open: r.open ?? 0, done: r.completed ?? 0 })}</td>
                  <td>{r.is_active ? <span className="badge">{t("rp.active")}</span> : <span className="text-xs text-slate-500">{t("rp.inactive")}</span>}</td>
                  <td>{canManage && <ActiveToggle raterId={r.rater_id} active={r.is_active} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-xs text-slate-500">{t("rp.poolNote")}</p>
      </section>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t("rp.boardTitle")}</h2>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link className="text-[var(--brand)] underline" href={all ? "/quan-tri/phan-cong" : "/quan-tri/phan-cong?all=1"}>{all ? t("rp.showOpen") : t("rp.showAll")}</Link>
            {canAssign && <AutoAssign />}
          </div>
        </div>
        {!!board.d.length && (
          <div className="flex flex-wrap gap-2 text-xs">
            {Object.entries(counts).map(([k, n]) => <span key={k} className={`rounded px-2 py-1 ${STATE_CLS[k] ?? "bg-slate-100"}`}>{t(`rp.st_${k}` as MessageKey)}: {n}</span>)}
          </div>
        )}
        {board.e && board.e !== "NOT_READY" ? <p className="text-sm text-red-700">{board.e}</p>
          : !board.d.length ? <p className="text-sm text-slate-600">{t("rp.boardEmpty")}</p> : (
          <table className="tbl">
            <thead><tr><th>{t("rp.candidate")}</th><th>{t("rp.part")}</th><th>{t("adm.rtSubmitted")}</th><th>{t("rp.passes")}</th><th>{t("adm.status")}</th></tr></thead>
            <tbody>
              {board.d.map((r) => {
                const passes = Array.from({ length: r.passes_needed }, (_, i) => r.passes.find((p) => p.pass_number === i + 1) ?? { pass_number: i + 1 });
                const taken = new Set(r.passes.map((p) => p.rater_id).filter(Boolean));
                const options = active.filter((a) => !taken.has(a.rater_id)).map((a) => ({ id: a.rater_id, label: `${a.rater_code} · ${a.display_name ?? a.email ?? ""}` }));
                return (
                  <tr key={r.evidence_record_id}>
                    <td>{r.candidate_name ?? "—"}<div className="text-xs text-slate-500">{r.session_code}{r.population ? ` · ${r.population}` : ""} · {r.level}{r.test_only ? " · test" : ""}</div></td>
                    <td>{r.kind === "FREE_RESPONSE" ? t("adm.rtFree") : <>{t("prac.taskN", { n: r.seq ?? 1 })}<div className="font-mono text-xs text-slate-500">{r.task_code}</div></>}</td>
                    <td className="text-xs">{fmt(r.submitted_at)}</td>
                    <td className="space-y-1">
                      {passes.map((p) => (
                        <div key={p.pass_number} className="flex items-center gap-2 text-xs">
                          <span className="w-14 text-slate-500">{t("rp.passN", { n: p.pass_number })}</span>
                          {"rater_code" in p && p.rater_code
                            ? <span>{p.rater_code}{p.rater_name ? ` · ${p.rater_name}` : ""} <span className="badge">{p.status}</span></span>
                            : canAssign ? <AssignOne evidenceId={r.evidence_record_id} pass={p.pass_number} raters={options} /> : <span className="text-red-700">{t("rp.unassigned")}</span>}
                        </div>
                      ))}
                    </td>
                    <td><span className={`rounded px-2 py-1 text-xs ${STATE_CLS[r.state] ?? "bg-slate-100"}`}>{t(`rp.st_${r.state}` as MessageKey)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <p className="text-xs text-slate-500">{t("rp.boardNote")}</p>
      </section>
    </div>
  );
}
