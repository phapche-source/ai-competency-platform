import Link from "next/link";
import { pickLang } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { loadFramework } from "@/lib/framework";
import { PageBanner } from "@/components/page-banner";

export default async function Page({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const [fw, { locale, t }] = await Promise.all([loadFramework(), getT()]);
  const other = locale === "vi" ? "en" : "vi";
  const L = (v: unknown) => pickLang(v, locale);
  const O = (v: unknown) => pickLang(v, other);
  const { f } = await searchParams;
  const current = fw.populations.find((p) => p.code === f) ?? fw.populations[0];

  return (
    <div className="space-y-8">
      <PageBanner label={t("site.aboutLabel")} title={t("framework.title")} image="/site/students.webp"
        lead={t("framework.counts", { p: fw.populations.length, d: fw.domains.length, c: fw.competencies.length, l: fw.levels.length })} />

      <div className="flex flex-wrap gap-2">
        {fw.populations.map((p) => (
          <Link key={p.code} href={`/khung?f=${p.code}`} className={p.code === current?.code ? "btn" : "btn-ghost"}>
            {p.code} · {L(p.name)}
          </Link>
        ))}
      </div>

      {current && (
        <div className="card">
          <h2 className="text-lg font-semibold">{current.code} — {L(current.name)}</h2>
          <p className="text-sm text-slate-500">{O(current.name)}</p>
          {current.description && <p className="mt-2 text-sm">{current.description}</p>}
          <p className="mt-2 text-xs text-slate-500">{t("framework.note")}</p>
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        {fw.domains.map((d) => (
          <div key={d.code} className="card">
            <div className="flex items-baseline gap-2">
              <span className="badge">{d.code}</span>
              <h3 className="font-semibold">{L(d.name)}</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">{O(d.name)}</p>
            <p className="mt-2 text-sm text-slate-600">{L(d.focus)}</p>
            <ul className="mt-3 space-y-2">
              {fw.competencies.filter((c) => c.domain === d.code).map((c) => (
                <li key={c.code} className="text-sm">
                  <span className="font-medium">{c.code} {L(c.name)}</span>
                  <span className="text-slate-400"> · {O(c.name)}</span>
                  {L(c.descriptor) && <p className="text-xs text-slate-500">{L(c.descriptor)}</p>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">{t("framework.levels")}</h2>
        <table className="tbl">
          <thead><tr><th>{t("framework.level")}</th><th>{t("framework.name")}</th><th>{t("framework.descriptor")}</th></tr></thead>
          <tbody>
            {fw.levels.map((l) => (
              <tr key={l.code}>
                <td className="font-medium">{l.code}</td>
                <td>{L(l.name)}<div className="text-xs text-slate-400">{O(l.name)}</div></td>
                <td>{L(l.descriptor)}<div className="text-xs text-slate-400">{O(l.descriptor)}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
