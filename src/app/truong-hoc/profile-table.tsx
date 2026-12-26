import { getT } from "@/i18n/server";
import type { Profile } from "@/lib/ops/school";

export async function ProfileTable({ rows }: { rows: Profile }) {
  const { t, locale } = await getT();
  return (
    <div className="space-y-2">
      <table className="tbl"><tbody>{rows.map((r) => (
        <tr key={r.domain}><td><b>{r.domain}</b> {locale === "vi" ? r.name.vi : r.name.en}</td><td className={r.enough ? "font-semibold" : "text-slate-500"}>{r.enough ? (r.level === "L0" ? t("sc.lv.L0") : r.level) : t("sc.notEnough")}</td><td className="text-slate-500">{t("sc.pieces", { c: r.counted, n: r.pieces })}</td></tr>
      ))}</tbody></table>
      <p className="text-xs text-slate-500">{t("sc.profileRule")}</p>
    </div>
  );
}
