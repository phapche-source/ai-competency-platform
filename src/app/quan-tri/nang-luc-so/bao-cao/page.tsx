import { requireRole } from "@/lib/auth";
import { contentLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { nlsError } from "@/lib/nls/api";
import { KINDS } from "@/lib/nls/types";
import { REPORT_VIEW } from "../shared";
import { ProgramSwitch } from "../tabs";
import { GROUPS, loadReport, type ReportQuery } from "./report";

export default async function Reports({ searchParams }: { searchParams: Promise<ReportQuery> }) {
  await requireRole(REPORT_VIEW);
  const [q, { t, locale }] = await Promise.all([searchParams, getT()]);
  const lang = contentLang(locale);
  let r;
  try { r = await loadReport(q); } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  const { programs, program, group, kind, report, strands } = r;
  const name = (g: string) => (g === "?" ? t("nlm.unknown") : ["TH", "THCS", "THPT"].includes(g) ? t(`nlm.stage.${g}` as MessageKey) : program.branches?.find((b) => b.code === g)?.name[lang] ?? g);
  const query = new URLSearchParams({ ct: program.code, nhom: group, loai: kind, ...(q.dv ? { dv: q.dv } : {}) });
  return (
    <div className="space-y-5 text-sm">
      <ProgramSwitch programs={programs.map((p) => ({ code: p.code, label: p.name[lang] }))} current={program.code} />
      <p className="text-slate-600">{t("nlm.rpLead")}</p>
      <form className="card flex flex-wrap items-end gap-3">
        <input type="hidden" name="ct" value={program.code} />
        <label>{t("nlm.groupBy")}<select name="nhom" className="input mt-1" defaultValue={group}>{GROUPS.map((g) => <option key={g} value={g}>{t(`nlm.g.${g}` as MessageKey)}</option>)}</select></label>
        <label>{t("nlm.kind")}<select name="loai" className="input mt-1" defaultValue={kind}>{KINDS.map((k) => <option key={k} value={k}>{t(`nl.kind.${k}` as MessageKey)}</option>)}</select></label>
        <label>{t("nlm.org")}<select name="dv" className="input mt-1" defaultValue={q.dv ?? ""}><option value="">{t("nlm.orgAll")}</option>{report.orgs.map((o) => <option key={o}>{o}</option>)}</select></label>
        <button className="btn">{t("nlm.view")}</button>
        <a className="btn-ghost" href={`/quan-tri/nang-luc-so/bao-cao/tai?${query}`}>{t("nlm.export")}</a>
      </form>
      <section className="card space-y-3">
        <p>{report.total == null && report.hidden ? t("nlm.totalHidden") : t("nlm.totalN", { n: report.total ?? 0 })} {report.hidden > 0 && t("nlm.hiddenN", { n: report.hidden })}</p>
        {report.rows.length > 0 && (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>{t(`nlm.g.${group}` as MessageKey)}</th><th>{t("nlm.count")}</th><th>{t("nlm.avgTheory")}</th><th>{t("nlm.avgPractical")}</th><th>{t("nlm.levels")}</th>{strands.map(([s, v]) => <th key={s}>{v}</th>)}</tr></thead>
            <tbody>{report.rows.map((x) => (
              <tr key={x.group}><td className="font-medium">{name(x.group)}</td><td>{x.n}</td><td>{x.theory ?? "—"}</td><td>{x.practical ?? "—"}</td>
                <td>{Object.entries(x.levels).map(([l, n]) => `${l === "-" ? t("nlm.noLevel") : l}: ${n}`).join(", ")}</td>{strands.map(([s]) => <td key={s}>{x.domains?.[s] != null ? `${x.domains[s]}%` : "—"}</td>)}</tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
