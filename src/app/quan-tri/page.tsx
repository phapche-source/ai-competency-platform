import Link from "next/link";
import { theoryCoverage } from "@/lib/bank/coverage";
import { getT } from "@/i18n/server";

export default async function Page() {
  const [rows, { t }] = await Promise.all([theoryCoverage(), getT()]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("adm.ovTitle")}</h1>
      <p className="text-sm text-slate-600">{t("adm.ovLead")}</p>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("adm.population")}</th><th>{t("adm.blueprint")}</th><th>{t("adm.haveNeed")}</th><th>{t("adm.easy")}</th><th>{t("adm.medium")}</th><th>{t("adm.hard")}</th><th>{t("adm.readyActive")}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.population}>
                <td><Link className="font-medium text-[var(--brand)]" href={`/quan-tri/ngan-hang?f=${r.population}`}>{r.population}</Link></td>
                <td className="text-xs">{r.blueprint ?? <span className="text-red-600">{t("adm.none")}</span>}</td>
                <td className={r.total >= r.target ? "text-green-700" : "text-amber-700"}>{r.total} / {r.target}</td>
                {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                  <td key={d} className={r.byDifficulty[d].have >= r.byDifficulty[d].need ? "text-green-700" : "text-amber-700"}>
                    {r.byDifficulty[d].have} / {r.byDifficulty[d].need}
                  </td>
                ))}
                <td>{r.ready}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
