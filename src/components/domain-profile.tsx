import { getT } from "@/i18n/server";

export type DomainRow = { domain: string; theory: Count | null; questions: Count | null; tasks: { seq: number; code: string; percent: number | null; met: boolean }[]; status: "SHOWN" | "NOT_SHOWN" | "NOT_ENOUGH"; level: string | null };
type Count = { correct: number; total: number };
const tone = { SHOWN: "!bg-emerald-100 !text-emerald-800", NOT_SHOWN: "!bg-amber-100 !text-amber-800", NOT_ENOUGH: "" };

/** D1–D8 across theory and practical. Missing evidence is said in words, never shown as zero. */
export async function DomainProfile({ rows, names }: { rows: DomainRow[]; names?: Record<string, string> }) {
  const { t } = await getT();
  const count = (c: Count | null) => (c ? `${c.correct}/${c.total}` : "—");
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">{t("lp.title")}</h3>
      <div className="overflow-x-auto">
        <table className="tbl text-sm">
          <thead><tr><th>{t("lp.domain")}</th><th>{t("lp.theory")}</th><th>{t("lp.questions")}</th><th>{t("lp.tasks")}</th><th>{t("lp.status")}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.domain}>
                <td><b>{r.domain}</b>{names?.[r.domain] && <div className="text-xs text-slate-500">{names[r.domain]}</div>}</td>
                <td>{count(r.theory)}</td><td>{count(r.questions)}</td>
                <td>{r.tasks.length ? r.tasks.map((x) => `${x.seq}: ${x.percent ?? "—"}%`).join(" · ") : "—"}</td>
                <td><span className={`badge ${tone[r.status]}`}>{t(`lp.s.${r.status}`, { l: r.level ?? "" })}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">{t("lp.lead")}</p>
    </div>
  );
}
