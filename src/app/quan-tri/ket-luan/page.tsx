import { hasAnyRole, requireRole } from "@/lib/auth";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ReopenButton, ReturnButton, type Pass } from "./board-buttons";
import { SignButton } from "./sign-button";

type RaterPass = { pass_number: number; status: string; percent?: number | null };
type Final = {
  state?: string | null; percent?: number | null; pass_threshold_pct?: number | null; critical_failure?: boolean | null; proposed_level?: string | null;
  points?: number | null; total_marks?: number | null; marks_status?: string | null; missing_task_slots?: number | null; defense?: string | null;
  part1?: { points?: number | null; marks?: number | null; fr_max?: number | null; fr_state?: string | null } | null;
  tasks?: { seq: number; marks?: number | null; points?: number | null; state?: string | null; passes?: (RaterPass | null)[] | null }[] | null;
};
const r1 = (n: unknown) => Math.round(Number(n) * 10) / 10;
type Row = {
  session_id: string; session_code?: string | null; candidate_name?: string | null; population?: string | null; level: string; test_only?: boolean;
  fingerprint?: string | null; stale_signatures?: number | null;
  final: Final | null; decided?: boolean | null; signatures?: { signer?: string; name?: string | null; signed_at: string }[] | null;
};

const TABS = ["READY", "WAITING", "DECIDED"] as const;
type Tab = (typeof TABS)[number];
const PAGE = 30;

export default async function Decisions({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; p?: string }> }) {
  const user = await requireRole(["EXAM_BOARD", "PRODUCT_OWNER"]);
  const canSign = hasAnyRole(user, ["EXAM_BOARD"]);
  const [sp, { t }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "READY";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(1000, Number(sp.p) || 1));
  const { data, error } = await supabase.rpc("app_decision_page", { p_tab: tab, p_query: q || null, p_limit: PAGE, p_offset: (page - 1) * PAGE });
  const { rows = [], counts = {} } = (data ?? {}) as { rows?: Row[]; counts?: Partial<Record<Tab, number>> };
  const pages = Math.max(1, Math.ceil((counts[tab] ?? 0) / PAGE));
  const href = (x: { tab?: Tab; p?: number }) => `/quan-tri/ket-luan?${new URLSearchParams({ tab: x.tab ?? tab, ...(q ? { q } : {}), ...(x.p && x.p > 1 ? { p: String(x.p) } : {}) })}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("adm.dcTitle")}</h1>
      <p className="text-sm text-slate-600">{t("adm.dcLead")}</p>
      {!canSign && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">{t("ops.dcViewOnly")}</p>}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {TABS.map((x) => (
          <Link key={x} href={href({ tab: x })} aria-current={x === tab ? "page" : undefined}
            className={`rounded-lg border px-3 py-1.5 ${x === tab ? "border-[var(--brand)] bg-white font-semibold text-[var(--brand)]" : "border-slate-200 text-slate-600"}`}>{t(`bd.tab.${x}`, { n: counts[x] ?? 0 })}</Link>
        ))}
        <form className="ml-auto flex w-full gap-2 sm:w-auto">
          <input type="hidden" name="tab" value={tab} />
          <input name="q" type="search" defaultValue={q} maxLength={100} placeholder={t("bd.search")} aria-label={t("bd.search")} className="input sm:w-64" />
          <button className="btn-ghost shrink-0">{t("desk.search")}</button>
        </form>
      </div>
      {error ? <p className="card text-red-700">{rpcError(t, error)}</p>
        : !rows.length ? <p className="card text-slate-600">{t("bd.empty")}</p> : (
        <div className="overflow-x-auto">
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
                    <td>{r.candidate_name ?? "—"}<div className="text-xs text-slate-400"><Link className="underline" href={`/quan-tri/ket-luan/${r.session_id}`}>{r.session_code}</Link>{r.population ? ` · ${r.population}` : ""}{r.test_only ? " · test" : ""}</div></td>
                    <td>{r.level}</td>
                    <td>
                      {f.percent != null ? `${Math.round(Number(f.percent) * 10) / 10}%` : "—"}
                      {f.total_marks ? <div className="text-xs text-slate-500">{t("adm.dcPoints", { p: f.points != null ? r1(f.points) : "—", m: r1(f.total_marks) })}</div> : null}
                      {f.part1?.marks ? <div className="text-xs text-slate-500">{t("adm.dcPart1", { p: f.part1.points != null ? r1(f.part1.points) : "—", m: r1(f.part1.marks) })}</div> : null}
                      {f.tasks?.length ? <div className="text-xs text-slate-500">{f.tasks.map((x) => `${t("prac.taskN", { n: x.seq })}: ${x.points != null ? r1(x.points) : "…"}/${x.marks ?? "?"}`).join(" · ")}</div> : null}
                      {f.marks_status === "PENDING_USAII" && <div className="text-xs text-amber-700">{t("adm.dcMarksPending")}</div>}
                      {f.missing_task_slots ? <div className="text-xs text-red-700">{t("adm.dcMissing", { n: f.missing_task_slots })}</div> : null}
                    </td>
                    <td>{f.pass_threshold_pct != null ? `> ${f.pass_threshold_pct}%` : "—"}</td>
                    <td className={!ready || incomplete ? "text-slate-500" : pass ? "font-semibold text-emerald-700" : "text-red-700"}>
                      {!ready && !r.decided ? t(f.state === "AWAITING_DEFENSE" ? "pr.waitDefense" : f.state === "AWAITING_THIRD_RATER" ? "adm.dcWaitThird" : "adm.dcWaitRaters")
                        : incomplete ? t("ops.dcIncomplete") : f.defense === "FAIL" ? t("pr.failDefense") : f.critical_failure ? t("adm.dcCriticalFail") : pass ? f.proposed_level : t("adm.dcFail")}
                    </td>
                    <td title={r.signatures?.map((x) => x.name ?? x.signer).join(", ")}>{signed}/2{!r.decided && !!r.stale_signatures && <div className="max-w-48 text-xs text-amber-700">{t("ops.dcStale", { n: r.stale_signatures })}</div>}</td>
                    <td>
                      <div className="flex flex-col items-start gap-2">
                        {r.decided ? <span className="text-xs text-emerald-700">{t("adm.dcDecided")}</span> : mine ? <span className="text-xs text-slate-500">{t("ops.dcYouSigned")}</span>
                          : canSign && ready && !incomplete && signed < 2 && <SignButton sessionId={r.session_id} fingerprint={r.fingerprint ?? null} />}
                        {canSign && !r.decided && <ReturnButton sessionId={r.session_id} name={r.candidate_name ?? r.session_code ?? ""} passes={returnable(f)} />}
                        {canSign && r.decided && <ReopenButton sessionId={r.session_id} name={r.candidate_name ?? r.session_code ?? ""} />}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav className="flex items-center gap-3 text-sm">
          {page > 1 && <Link className="btn-ghost" href={href({ p: page - 1 })}>{t("desk.prevPage")}</Link>}
          <span>{t("desk.pageOf", { n: page, m: pages })}</span>
          {page < pages && <Link className="btn-ghost" href={href({ p: page + 1 })}>{t("desk.nextPage")}</Link>}
        </nav>
      )}
    </div>
  );
}

/** Finished markings a board member may send back; when a third rater has marked, only that one counts. */
function returnable(f: Final): Pass[] {
  const out: Pass[] = [];
  for (const task of f.tasks ?? []) {
    const passes = (task.passes ?? []).filter((x): x is RaterPass => !!x);
    const third = passes.some((x) => x.pass_number === 3);
    for (const x of passes) if (x.status === "COMPLETED" && (!third || x.pass_number === 3)) out.push({ seq: task.seq, pass: x.pass_number, percent: x.percent ?? null });
  }
  if (f.part1?.fr_max && f.part1.fr_state === "FINAL") for (const pass of [1, 2]) out.push({ seq: null, pass, percent: null });
  return out;
}
