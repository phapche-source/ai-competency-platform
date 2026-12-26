import Link from "next/link";
import { getT } from "@/i18n/server";
import { mySchool } from "../data";
import { PupilForm } from "../pupil-form";

export default async function Pupils() {
  const [s, { t }] = await Promise.all([mySchool(), getT()]);
  if (!s) return null;
  return (
    <div className="space-y-5">
      <details className="card" open={!s.pupils.length}><summary className="cursor-pointer font-semibold">{t("sc.addPupil")}</summary><PupilForm /></details>
      {s.pupils.length > 0 && (
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>{t("sc.code")}</th><th>{t("sc.name")}</th><th>{t("sc.grade")}</th><th>{t("sc.stage")}</th><th /></tr></thead>
          <tbody>{s.pupils.map((p) => (
            <tr key={p.id} className={p.active ? "" : "opacity-60"}>
              <td>{p.code}</td><td><Link className="text-[var(--brand)] underline" href={`/truong-hoc/hoc-sinh/${p.id}`}>{p.name}</Link></td><td>{p.grade}{p.class ? ` · ${p.class}` : ""}</td><td>{p.stage}</td>
              <td>{!p.consent && <span className="badge !bg-amber-100 !text-amber-800">{t("sc.noConsent")}</span>}{!p.active && <span className="badge">{t("sc.inactive")}</span>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}
