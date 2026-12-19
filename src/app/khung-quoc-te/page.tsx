import Link from "next/link";
import { pickLang } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { INTL_FRAMEWORKS } from "@/lib/site/intl-frameworks";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("intl.title")} · AIVAC` };
}

export default async function Page() {
  const { locale, t } = await getT();
  const L = (v: { vi: string; en: string }) => pickLang(v, locale);
  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-bold">{t("intl.title")}</h1>
        <p className="mt-2 max-w-3xl text-slate-600">{t("intl.lead")}</p>
      </div>

      <section className="card overflow-x-auto">
        <h2 className="mb-3 text-lg font-semibold">{t("intl.compareTitle")}</h2>
        <table className="tbl min-w-[760px]">
          <thead><tr><th>{t("intl.colFramework")}</th><th>{t("intl.issuer")}</th><th>{t("intl.year")}</th><th>{t("intl.audience")}</th><th>{t("intl.levels")}</th><th>{t("intl.colAssess")}</th></tr></thead>
          <tbody>
            <tr className="bg-[var(--brand-soft)]">
              <td className="font-semibold text-[var(--brand)]"><Link href="/khung">{t("intl.aivacRow")}</Link></td>
              <td>{t("intl.aivacIssuer")}</td><td>2026</td><td>{t("intl.aivacAudience")}</td><td>{t("intl.aivacLevels")}</td>
              <td className="font-semibold text-green-700">{t("intl.yes")}</td>
            </tr>
            {INTL_FRAMEWORKS.map((f) => (
              <tr key={f.code}>
                <td className="font-medium"><a href={`#${f.code}`} className="hover:text-[var(--brand)]">{L(f.name)}</a></td>
                <td>{L(f.issuer)}</td><td>{f.year}</td><td>{L(f.audience)}</td><td>{L(f.levels)}</td>
                <td className="text-slate-500">{f.assessed ? t("intl.yes") : t("intl.no")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {INTL_FRAMEWORKS.map((f) => (
          <article key={f.code} id={f.code} className="card scroll-mt-6 space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{L(f.name)}</h2>
              <p className="text-sm text-slate-500">{L(f.issuer)} · {f.year}</p>
            </div>
            <dl className="space-y-2 text-sm">
              <div><dt className="font-medium text-slate-700">{t("intl.audience")}</dt><dd className="text-slate-600">{L(f.audience)}</dd></div>
              <div><dt className="font-medium text-slate-700">{t("intl.structure")}</dt><dd className="text-slate-600">{L(f.structure)}</dd></div>
              <div><dt className="font-medium text-slate-700">{t("intl.levels")}</dt><dd className="text-slate-600">{L(f.levels)}</dd></div>
            </dl>
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
              {f.points.map((p, i) => <li key={i}>{L(p)}</li>)}
            </ul>
            <a href={f.url} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-medium text-[var(--brand)]">{t("intl.source")} ↗</a>
          </article>
        ))}
      </section>

      <section className="rounded-2xl bg-[var(--brand-soft)] px-6 py-8">
        <h2 className="text-xl font-semibold">{t("intl.howTitle")}</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {(["how1", "how2", "how3", "how4"] as const).map((k) => (
            <li key={k} className="rounded-xl bg-white p-4 text-sm text-slate-700 shadow-sm">{t(`intl.${k}`)}</li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/khung" className="btn">{t("site.ctaFramework")}</Link>
          <Link href="/dang-ky-thi" className="btn-ghost">{t("site.ctaBook")}</Link>
        </div>
      </section>

      <p className="text-xs text-slate-500">{t("intl.note")}</p>
    </div>
  );
}
