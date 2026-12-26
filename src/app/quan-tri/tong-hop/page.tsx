import { requireRole } from "@/lib/auth";
import { examErrorText, getT } from "@/i18n/server";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { filterSummary, loadSummary, summaryState, type SummaryRow } from "@/lib/exam/results";
import { Pager, PAGE_SIZE, pageNumber } from "../pager";
import { cleanQuery, LEVELS, POPULATIONS, STATES, SUMMARY_ROLES, type SummaryQuery } from "./shared";

const r1 = (n: unknown) => Math.round(Number(n) * 10) / 10;
const STATE_CLS: Record<string, string> = {
  pending: "text-slate-600", third: "text-amber-700", pass: "font-semibold text-emerald-700", fail: "text-red-700", critical: "text-red-700", none: "text-slate-400",
};

export default async function ScoreSummary({ searchParams }: { searchParams: Promise<SummaryQuery> }) {
  await requireRole(SUMMARY_ROLES);
  const sp = await searchParams;
  const q = cleanQuery(sp);
  const { t, locale } = await getT();
  let data: { rows: SummaryRow[]; fallback: boolean };
  try {
    data = await loadSummary(q.pop);
  } catch (e) {
    return <p className="card text-red-700">{await examErrorText(e, "result.loadError")}</p>;
  }
  const rows = filterSummary(data.rows, { state: q.state, level: q.level, search: q.q });
  const st = rows.map(summaryState);
  const decided = st.filter((s) => s === "pass" || s === "fail" || s === "critical").length;
  const passed = st.filter((s) => s === "pass").length;
  const page = pageNumber(sp.p, rows.length);
  const first = (page - 1) * PAGE_SIZE;
  const kpis: [MessageKey, string | number][] = [
    ["sum.kpiCandidates", new Set(rows.map((r) => r.email ?? r.registration_id)).size],
    ["ops.kpiAttempts", rows.length],
    ["sum.kpiTheory", rows.filter((r) => r.theory).length],
    ["sum.kpiPractical", rows.filter((r) => r.practical).length],
    ["sum.kpiPending", st.filter((s) => s === "pending" || s === "third").length],
    ["sum.kpiPass", passed],
    ["sum.kpiPassRate", decided ? `${Math.round((100 * passed) / decided)}%` : "—"],
  ];
  const csvHref = `/quan-tri/tong-hop/csv?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString()}`;
  const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString(dateLocale(locale)) : "");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("sum.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("sum.lead")}</p>
      </div>
      {data.fallback && <p className="card text-amber-800">{t("sum.notReady")}</p>}

      <form className="card flex flex-wrap items-end gap-3 text-sm" method="get">
        <label>{t("sum.framework")}
          <select name="pop" defaultValue={q.pop ?? ""} className="input mt-1 block">
            <option value="">{t("sum.all")}</option>{POPULATIONS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label>{t("sum.level")}
          <select name="level" defaultValue={q.level ?? ""} className="input mt-1 block">
            <option value="">{t("sum.all")}</option>{LEVELS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label>{t("sum.state")}
          <select name="state" defaultValue={q.state ?? ""} className="input mt-1 block">
            <option value="">{t("sum.all")}</option>{STATES.map((s) => <option key={s} value={s}>{t(`sum.st_${s}` as MessageKey)}</option>)}
          </select>
        </label>
        <label className="grow">{t("sum.search")}
          <input name="q" defaultValue={q.q ?? ""} className="input mt-1 block w-full" />
        </label>
        <button className="btn">{t("sum.filter")}</button>
        <a className="btn-ghost" href={csvHref}>{t("sum.exportCsv")}</a>
      </form>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
        {kpis.map(([k, v]) => (
          <div key={k} className="card !p-3"><div className="text-2xl font-bold">{v}</div><div className="text-xs text-slate-500">{t(k)}</div></div>
        ))}
      </div>

      {!rows.length ? <p className="card text-slate-600">{t("sum.empty")}</p> : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr>
              <th>{t("sum.candidate")}</th><th>{t("sum.theory")}</th><th>{t("sum.practical")}</th><th>{t("sum.part1")}</th>
              <th>{t("sum.tasks")}</th><th>{t("sum.total")}</th><th>{t("sum.result")}</th><th>{t("sum.board")}</th><th>{t("sum.credential")}</th>
            </tr></thead>
            <tbody>
              {rows.slice(first, first + PAGE_SIZE).map((r, i) => {
                const p = r.practical; const f = p?.final ?? null; const s = st[first + i];
                return (
                  <tr key={r.registration_id}>
                    <td>{r.candidate_name ?? "—"}<div className="text-xs text-slate-500">{[r.population, r.candidate_code, r.email].filter(Boolean).join(" · ")}</div></td>
                    <td>
                      {r.theory ? <>{r.theory.scaled_score != null ? r1(r.theory.scaled_score) : "—"}<span className="text-xs text-slate-500">/130</span>
                        <div className="text-xs text-slate-500">{[r.theory.band_code, r.theory.max_practical_level && `≤ ${r.theory.max_practical_level}`, r.theory.test_only && t("sum.test")].filter(Boolean).join(" · ")}</div></>
                        : <span className="text-slate-400">{t("sum.noTheory")}</span>}
                    </td>
                    <td>{p ? <>{p.level}<div className="text-xs text-slate-500">{p.session_code}{p.test_only ? ` · ${t("sum.test")}` : ""}<br />{fmtDate(p.submitted_at)}</div></> : <span className="text-slate-400">{t("sum.noPractical")}</span>}</td>
                    <td>{f?.part1?.marks ? `${f.part1.points != null ? r1(f.part1.points) : "—"}/${r1(f.part1.marks)}` : "—"}</td>
                    <td className="text-xs">{f?.tasks?.length ? f.tasks.map((x) => <div key={x.seq}>{t("prac.taskN", { n: x.seq })}: {x.state === "FINAL" ? `${r1(x.points ?? 0)}/${r1(x.marks ?? 0)}` : "…"}</div>) : "—"}</td>
                    <td>{f?.state === "FINAL" && f.total_marks ? <>{r1(f.percent ?? 0)}%<div className="text-xs text-slate-500">{r1(f.points ?? 0)}/{r1(f.total_marks)} · &gt;{f.pass_threshold_pct}%</div></> : "—"}</td>
                    <td className={STATE_CLS[s]}>{t(`sum.st_${s}` as MessageKey)}{s === "pass" && f?.proposed_level ? ` ${f.proposed_level}` : ""}</td>
                    <td>{p ? (p.decided ? "✓" : `${p.signatures ?? 0}/2`) : "—"}</td>
                    <td className="text-xs">{r.credential?.credential_code ?? r.credential?.status ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} total={rows.length} query={q} />
      <p className="text-xs text-slate-500">{t("sum.testNote")}</p>
    </div>
  );
}
