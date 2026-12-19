import Link from "next/link";
import { pickLang } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { loadFramework } from "@/lib/framework";
import { listNews } from "@/lib/news/store";
import { INTL_FRAMEWORKS } from "@/lib/site/intl-frameworks";
import { NewsCard } from "@/components/news-card";

export default async function Home() {
  const [fw, { locale, t }, news] = await Promise.all([loadFramework(), getT(), listNews(null, 6)]);
  const other = locale === "vi" ? "en" : "vi";
  const stats = [
    { n: fw.populations.length, label: t("site.statPop") },
    { n: fw.domains.length, label: t("site.statDom") },
    { n: fw.competencies.length, label: t("site.statComp") },
    { n: fw.levels.length, label: t("site.statLvl") },
  ];
  const why = [1, 2, 3].map((i) => ({ title: t(`site.why${i}T` as MessageKey), text: t(`site.why${i}` as MessageKey) }));
  const path = [1, 2, 3, 4].map((i) => ({ title: t(`site.path${i}T` as MessageKey), text: t(`site.path${i}` as MessageKey) }));

  return (
    <div className="space-y-14">
      <section className="rounded-2xl bg-gradient-to-br from-[var(--brand)] to-[#1e5bc6] px-8 py-14 text-white">
        <p className="text-sm uppercase tracking-wider opacity-80">{t("site.heroKicker")}</p>
        <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{t("site.heroTitle")}</h1>
        <p className="mt-4 max-w-3xl text-base opacity-90">{t("site.heroLead")}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/dang-ky-thi" className="inline-block rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[var(--brand)]">{t("site.ctaBook")}</Link>
          <Link href="/khung" className="inline-block rounded-lg border border-white/60 px-5 py-2.5 text-sm font-semibold text-white">{t("site.ctaFramework")}</Link>
          <Link href="/khung-quoc-te" className="inline-block rounded-lg border border-white/60 px-5 py-2.5 text-sm font-semibold text-white">{t("site.ctaIntl")}</Link>
        </div>
        <dl className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-xl bg-white/10 px-4 py-3">
              <dt className="text-3xl font-bold">{s.n}</dt>
              <dd className="text-sm opacity-85">{s.label}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="mb-4 text-2xl font-semibold">{t("site.whyTitle")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {why.map((w) => (
            <div key={w.title} className="card">
              <h3 className="font-semibold text-[var(--brand)]">{w.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{w.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-2xl font-semibold">{t("home.populations")}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fw.populations.map((p) => (
            <Link key={p.code} href={`/khung?f=${p.code}`} className="card hover:border-[var(--brand)]">
              <span className="badge">{p.code}</span>
              <h3 className="mt-2 font-semibold">{pickLang(p.name, locale)}</h3>
              <p className="text-sm text-slate-500">{pickLang(p.name, other)}</p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-semibold">{t("site.domainsTitle")}</h2>
          <Link href="/khung" className="text-sm font-medium text-[var(--brand)]">{t("site.domainsMore")}</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {fw.domains.map((d) => (
            <div key={d.code} className="card">
              <span className="badge">{d.code}</span>
              <h3 className="mt-2 font-semibold">{pickLang(d.name, locale)}</h3>
              <p className="mt-1 line-clamp-3 text-xs text-slate-500">{pickLang(d.focus, locale)}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-2xl font-semibold">{t("site.pathTitle")}</h2>
        <ol className="grid gap-4 md:grid-cols-4">
          {path.map((p, i) => (
            <li key={p.title} className="card">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand)] text-sm font-bold text-white">{i + 1}</span>
              <h3 className="mt-3 font-semibold">{p.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{p.text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="card">
            <h3 className="font-semibold">{t("home.stage1")}</h3>
            <table className="tbl mt-3">
              <thead><tr><th>{t("home.scoreM")}</th><th>{t("home.practicalAllowed")}</th></tr></thead>
              <tbody>
                {fw.eligibility.map((b) => (
                  <tr key={b.code}><td>{b.min} – {Math.floor(b.max)}</td><td>{b.maxPracticalLevel ? t("home.upTo", { level: b.maxPracticalLevel }) : t("home.notEligible")}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card">
            <h3 className="font-semibold">{t("home.stage2")}</h3>
            <table className="tbl mt-3">
              <thead><tr><th>{t("home.level")}</th><th>{t("home.certificate")}</th><th>{t("home.pass")}</th></tr></thead>
              <tbody>
                {fw.practical.map((s) => {
                  const [main, sub] = locale === "vi" ? [s.titleVi, s.titleEn] : [s.titleEn || s.titleVi, s.titleVi];
                  return <tr key={s.level}><td>{s.level}</td><td>{main} <span className="text-slate-400">({sub})</span></td><td>{s.passPct != null ? `${s.passPct}%` : "—"}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="rounded-2xl bg-[var(--brand-soft)] px-6 py-8">
        <h2 className="text-2xl font-semibold">{t("site.intlTitle")}</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-700">{t("site.intlLead")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {INTL_FRAMEWORKS.map((f) => (
            <span key={f.code} className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs">{pickLang(f.name, locale)} · {f.year}</span>
          ))}
        </div>
        <Link href="/khung-quoc-te" className="mt-5 inline-block text-sm font-medium text-[var(--brand)]">{t("site.intlMore")}</Link>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-semibold">{t("site.newsTitle")}</h2>
          <Link href="/tin-tuc" className="text-sm font-medium text-[var(--brand)]">{t("site.newsMore")}</Link>
        </div>
        {news.items.length === 0 ? (
          <p className="text-sm text-slate-500">{t("site.newsEmpty")}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {news.items.map((n) => (
              <NewsCard key={n.id} n={n} locale={locale} pinnedLabel={t("news.pinned")}
                topicLabel={n.topic ? t(`news.topic.${n.topic}` as MessageKey) : undefined} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
