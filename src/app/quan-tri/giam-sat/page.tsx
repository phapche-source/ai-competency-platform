import { dateLocale } from "@/i18n/config";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { Pager, PAGE_SIZE, pageNumber } from "../pager";

const PROCTOR_REVIEWERS = ["EXAM_OPS", "EXAM_BOARD", "PRODUCT_OWNER"];

type Row = {
  session_id: string; session_code: string | null; status: string; started_at: string | null; submitted_at: string | null;
  test_only: boolean; full_name: string | null; population: string | null;
  critical: number; warning: number; info: number; snapshots: number; flagged_snapshots: number;
};

export default async function ProctorQueue({ searchParams }: { searchParams: Promise<{ q?: string; p?: string }> }) {
  await requireRole(PROCTOR_REVIEWERS);
  const sp = await searchParams;
  const search = (sp.q ?? "").trim().slice(0, 80);
  const { t, locale } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_proctor_review_queue");
  const needle = search.toLocaleLowerCase("vi");
  const all = (data as Row[] | null) ?? [];
  const rows = all.filter((r) => !needle || `${r.full_name ?? ""} ${r.session_code ?? ""}`.toLocaleLowerCase("vi").includes(needle)).sort((a, b) => b.critical - a.critical || b.warning - a.warning);
  const page = pageNumber(sp.p, rows.length);
  const fmt = (d: string | null) => (d ? new Date(d).toLocaleString(dateLocale(locale)) : "—");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("admin.pqTitle")}</h1>
      <p className="text-sm text-slate-600">{t("admin.pqLead")}</p>
      {all.length > PAGE_SIZE && (
        <form method="get" className="card flex flex-wrap items-end gap-3 text-sm">
          <label className="grow">{t("adm.pqSearch")}<input name="q" defaultValue={search} className="input mt-1 block w-full" /></label>
          <button className="btn">{t("sum.filter")}</button>
        </form>
      )}
      {error ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {/does not exist|could not find/i.test(error.message) ? t("admin.pqNotReady") : error.message}
        </p>
      ) : !rows.length ? (
        <p className="card text-slate-600">{t("admin.pqEmpty")}</p>
      ) : (
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr>
            <th>{t("admin.pqCandidate")}</th><th>{t("admin.pqSession")}</th>
            <th>{t("admin.pqCritical")}</th><th>{t("admin.pqWarning")}</th><th>{t("admin.pqInfo")}</th><th>{t("admin.pqSnapshots")}</th>
          </tr></thead>
          <tbody>
            {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r) => (
              <tr key={r.session_id}>
                <td><Link className="text-[var(--brand)] underline" href={`/quan-tri/giam-sat/${r.session_id}`}>{r.full_name ?? "—"}</Link>
                  <div className="text-xs text-slate-400">{r.population} {r.test_only ? "· test" : ""}</div></td>
                <td className="text-xs">{r.session_code ?? r.session_id.slice(0, 8)}<div className="text-slate-400">{fmt(r.started_at)} · {r.status}</div></td>
                <td className={r.critical ? "font-bold text-red-700" : ""}>{r.critical}</td>
                <td className={r.warning ? "font-semibold text-amber-700" : ""}>{r.warning}</td>
                <td>{r.info}</td>
                <td>{r.snapshots}{r.flagged_snapshots ? <span className="text-red-700"> ({r.flagged_snapshots}⚑)</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <Pager page={page} total={rows.length} query={{ q: search }} />
    </div>
  );
}
