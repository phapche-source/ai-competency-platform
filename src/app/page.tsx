import Link from "next/link";
import { pickLang } from "@/i18n/config";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { loadFramework } from "@/lib/framework";
import { listNews } from "@/lib/news/store";
import { INTL_FRAMEWORKS } from "@/lib/site/intl-frameworks";
import { NewsCard } from "@/components/news-card";

/* Small line icons (stroke = currentColor). */
const ICONS = {
  globe: "M12 3a9 9 0 100 18 9 9 0 000-18zm0 0c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9m0-18C9.5 5.5 8.5 8.5 8.5 12s1 6.5 3.5 9M3.5 9h17M3.5 15h17",
  flag: "M5 21V4m0 0h11l-2 4 2 4H5",
  check: "M9 12l2 2 4-4m5 2a8 8 0 11-16 0 8 8 0 0116 0z",
  user: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM4 21a8 8 0 0116 0",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2",
  arrow: "M5 12h14m-6-6l6 6-6 6",
};
function Icon({ d, className = "h-6 w-6" }: { d: string; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden><path d={d} /></svg>;
}

export default async function Home() {
  const [fw, { locale, t }, news] = await Promise.all([loadFramework(), getT(), listNews(null, 6)]);
  const other = locale === "vi" ? "en" : "vi";
  const stats = [
    { n: fw.populations.length, label: t("site.statPop") },
    { n: fw.domains.length, label: t("site.statDom") },
    { n: fw.competencies.length, label: t("site.statComp") },
    { n: fw.levels.length, label: t("site.statLvl") },
  ];
  const why = [
    { icon: ICONS.globe, title: t("site.why1T"), text: t("site.why1") },
    { icon: ICONS.flag, title: t("site.why2T"), text: t("site.why2") },
    { icon: ICONS.check, title: t("site.why3T"), text: t("site.why3") },
  ];
  const path = [1, 2, 3, 4].map((i) => ({ title: t(`site.path${i}T` as MessageKey), text: t(`site.path${i}` as MessageKey) }));

  return (
    <div className="-mt-8 -mb-24">
      {/* HERO */}
      <section className="bleed relative flex min-h-[86vh] items-center overflow-hidden bg-[var(--ink)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/site/hero.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#000d1a]/70 via-[#001a4d]/60 to-[#000d1a]" />
        <div className="wrap relative z-10 py-20 text-center text-white">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-[#3d8bff]" />{t("site.heroBadge")}
          </span>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            {t("site.heroTitle1")}<br /><span className="text-grad">{t("site.heroTitle2")}</span>
          </h1>
          <p className="mt-4 text-sm font-medium uppercase tracking-[0.2em] text-[#8fbaff]">{t("site.heroSub")}</p>
          <p className="mx-auto mt-5 max-w-3xl text-base text-white/80 sm:text-lg">{t("site.heroLead")}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/dang-ky-thi" className="pill-blue">{t("site.ctaBook")}</Link>
            <Link href="/khung" className="pill-white">{t("site.ctaFramework")}</Link>
            <Link href="/khung-quoc-te" className="pill-white">{t("site.ctaIntl")}</Link>
          </div>
          <dl className="mx-auto mt-14 grid max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label}>
                <dt className="text-4xl font-black">{s.n}</dt>
                <dd className="mt-1 text-xs uppercase tracking-wider text-white/60">{s.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ABOUT */}
      <section className="bleed bg-white py-24">
        <div className="wrap grid items-center gap-12 lg:grid-cols-2">
          <div>
            <span className="label-pill">{t("site.aboutLabel")}</span>
            <h2 className="h-display mt-4">{t("site.aboutH1")}<br /><span className="font-light italic text-slate-400">{t("site.aboutH2")}</span></h2>
            <p className="mt-5 text-slate-600">{t("site.aboutLead")}</p>
            <div className="mt-8 space-y-5">
              {why.map((w) => (
                <div key={w.title} className="flex gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--sky)] text-[var(--blue)]"><Icon d={w.icon} /></span>
                  <div>
                    <h3 className="font-bold text-[var(--navy)]">{w.title}</h3>
                    <p className="mt-1 text-sm text-slate-600">{w.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/site/students.webp" alt="" className="aspect-[4/3] w-full rounded-3xl object-cover shadow-2xl" />
            <div className="absolute -bottom-6 -left-4 rounded-2xl bg-white p-5 shadow-xl sm:-left-8">
              <p className="text-4xl font-black text-[var(--blue)]">{fw.competencies.length}</p>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{t("site.statComp")}</p>
            </div>
            <div className="absolute -right-3 -top-5 rounded-2xl bg-[var(--navy)] p-5 text-white shadow-xl">
              <p className="text-4xl font-black">{fw.levels.length}</p>
              <p className="text-xs font-medium uppercase tracking-wider text-white/70">{t("site.statLvl")}</p>
            </div>
          </div>
        </div>
      </section>

      {/* POPULATIONS */}
      <section className="bleed bg-[var(--sky)] py-24">
        <div className="wrap">
          <div className="grid gap-6 md:grid-cols-2 md:items-end">
            <div>
              <span className="label-pill">{t("site.popLabel")}</span>
              <h2 className="h-display mt-4">{t("site.popH1")}<br /><span className="text-[var(--blue)]">{t("site.popH2")}</span></h2>
            </div>
            <p className="text-slate-600 md:text-right">{t("site.popLead")}</p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {fw.populations.map((p, i) => (
              <Link key={p.code} href={`/khung?f=${p.code}`} className="lift group relative overflow-hidden rounded-3xl bg-white p-6 shadow-sm">
                <span className="absolute -right-2 -top-6 text-[7rem] font-black leading-none text-[var(--sky)] transition group-hover:text-[#dbe8ff]">{i + 1}</span>
                <div className="relative">
                  <span className="rounded-full bg-[var(--blue)] px-3 py-1 text-xs font-bold text-white">{p.code}</span>
                  <h3 className="mt-4 text-lg font-bold text-[var(--navy)]">{p.code === "F3" && (locale === "vi" || locale === "en") ? t("book.fwNameF3") : pickLang(p.name, locale)}</h3>
                  <p className="text-sm text-slate-500">{pickLang(p.name, other)}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--blue)]">{t("home.cta")} <Icon d={ICONS.arrow} className="h-4 w-4" /></span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* DOMAINS (dark) */}
      <section className="bleed relative overflow-hidden bg-[var(--ink)] py-24 text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/site/circuit-dark.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        <div className="wrap relative">
          <div className="grid gap-6 md:grid-cols-2 md:items-end">
            <div>
              <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#8fbaff]">{t("site.domLabel")}</span>
              <h2 className="mt-4 text-3xl font-black leading-tight md:text-5xl">{t("site.domainsTitle")}</h2>
            </div>
            <p className="text-white/70 md:text-right">{t("site.domLead")}</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {fw.domains.map((d) => (
              <div key={d.code} className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur transition hover:border-[#3d8bff]/60 hover:bg-white/10">
                <span className="text-grad text-3xl font-black">{d.code}</span>
                <h3 className="mt-2 font-bold">{pickLang(d.name, locale)}</h3>
                <p className="mt-2 line-clamp-4 text-xs text-white/60">{pickLang(d.focus, locale)}</p>
              </div>
            ))}
          </div>
          <Link href="/khung" className="pill-white mt-10">{t("site.domainsMore")}</Link>
        </div>
      </section>

      {/* PATH */}
      <section className="bleed bg-white py-24">
        <div className="wrap">
          <span className="label-pill">{t("site.pathLabel")}</span>
          <h2 className="h-display mt-4">{t("site.pathTitle")}</h2>
          <ol className="relative mt-12 grid gap-8 md:grid-cols-4">
            <span className="absolute left-0 right-0 top-6 hidden h-0.5 bg-gradient-to-r from-[var(--blue)] via-[#3d8bff] to-[#00c2ff] md:block" aria-hidden />
            {path.map((p, i) => (
              <li key={p.title} className="relative">
                <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[var(--blue)] text-lg font-black text-white ring-8 ring-white">{i + 1}</span>
                <h3 className="mt-4 text-lg font-bold text-[var(--navy)]">{p.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{p.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-14 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            <div className="relative overflow-hidden rounded-3xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/site/exam-room.webp" alt="" className="h-full min-h-64 w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#001a4d]/90 via-transparent" />
              <div className="absolute bottom-0 p-6 text-white">
                <h3 className="text-xl font-bold">{t("site.why3T")}</h3>
                <p className="mt-1 max-w-md text-sm text-white/80">{t("site.why3")}</p>
              </div>
            </div>
            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-100 bg-[var(--sky)] p-6">
                <h3 className="font-bold text-[var(--navy)]">{t("home.stage1")}</h3>
                <p className="mt-1 text-sm text-slate-600">{t("home.stage1Text")}</p>
                <table className="tbl mt-3">
                  <thead><tr><th>{t("home.scoreM")}</th><th>{t("home.practicalAllowed")}</th></tr></thead>
                  <tbody>
                    {fw.eligibility.map((b) => (
                      <tr key={b.code}><td>{b.min} – {Math.floor(b.max)}</td><td>{b.maxPracticalLevel ? t("home.upTo", { level: b.maxPracticalLevel }) : t("home.notEligible")}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="rounded-3xl border border-slate-100 bg-[var(--sky)] p-6">
                <h3 className="font-bold text-[var(--navy)]">{t("home.stage2")}</h3>
                <p className="mt-1 text-sm text-slate-600">{t("home.stage2Text")}</p>
                <table className="tbl mt-3">
                  <thead><tr><th>{t("home.level")}</th><th>{t("home.certificate")}</th><th>{t("home.pass")}</th></tr></thead>
                  <tbody>
                    {fw.practical.map((s) => {
                      const [main, sub] = locale === "vi" ? [s.titleVi, s.titleEn] : [s.titleEn || s.titleVi, s.titleVi];
                      return <tr key={s.level}><td className="font-semibold">{s.level}</td><td>{main} <span className="text-slate-400">({sub})</span></td><td>{s.passPct != null ? `${s.passPct}%` : "—"}</td></tr>;
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CERTIFICATE */}
      <section className="bleed bg-gradient-to-br from-[var(--navy)] to-[var(--blue)] py-20 text-white">
        <div className="wrap grid items-center gap-10 lg:grid-cols-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/site/certified.webp" alt="" className="aspect-video w-full rounded-3xl object-cover shadow-2xl" />
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">{t("site.certLabel")}</span>
            <h2 className="mt-4 text-3xl font-black leading-tight md:text-4xl">{t("site.certTitle")}</h2>
            <p className="mt-4 text-white/80">{t("site.certText")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/xac-minh" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[var(--blue)]"><Icon d={ICONS.qr} className="h-5 w-5" />{t("site.certCta")}</Link>
              <Link href="/dang-ky-thi" className="pill-white">{t("site.ctaBook")}</Link>
            </div>
          </div>
        </div>
      </section>

      {/* INTERNATIONAL */}
      <section className="bleed relative overflow-hidden bg-[var(--sky)] py-24">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/site/circuit-light.webp" alt="" className="pointer-events-none absolute -bottom-10 -left-10 w-80 opacity-60" />
        <div className="wrap relative">
          <span className="label-pill">{t("site.intlLabel")}</span>
          <h2 className="h-display mt-4">{t("site.intlTitle")}</h2>
          <p className="mt-4 max-w-3xl text-slate-600">{t("site.intlLead")}</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {INTL_FRAMEWORKS.map((f) => (
              <Link key={f.code} href={`/khung-quoc-te#${f.code}`} className="lift rounded-2xl bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-[var(--blue)]">{f.year}</span>
                <h3 className="mt-1 text-sm font-bold leading-snug text-[var(--navy)]">{pickLang(f.name, locale)}</h3>
                <p className="mt-2 text-xs text-slate-500">{pickLang(f.issuer, locale)}</p>
              </Link>
            ))}
          </div>
          <Link href="/khung-quoc-te" className="pill-blue mt-10">{t("site.intlMore")}</Link>
        </div>
      </section>

      {/* NEWS */}
      <section className="bleed bg-white py-24">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="label-pill">{t("site.newsLabel")}</span>
              <h2 className="h-display mt-4">{t("site.newsTitle")}</h2>
            </div>
            <Link href="/tin-tuc" className="pill-light">{t("site.newsMore")}</Link>
          </div>
          {news.items.length === 0 ? (
            <p className="mt-8 text-sm text-slate-500">{t("site.newsEmpty")}</p>
          ) : (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {news.items.map((n) => (
                <NewsCard key={n.id} n={n} locale={locale} pinnedLabel={t("news.pinned")}
                  topicLabel={n.topic ? t(`news.topic.${n.topic}` as MessageKey) : undefined} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* CLOSING CTA */}
      <section className="bleed relative overflow-hidden py-24 text-center text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/site/auditorium.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#001a4d]/95 to-[#0052cc]/85" />
        <div className="wrap relative">
          <h2 className="mx-auto max-w-3xl text-3xl font-black leading-tight md:text-5xl">{t("site.ctaTitle")}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-white/80">{t("site.ctaText")}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/dang-ky-thi" className="inline-flex items-center rounded-full bg-white px-7 py-3 text-sm font-bold text-[var(--blue)] shadow-lg">{t("site.ctaBook")}</Link>
            <Link href="/khung" className="pill-white">{t("site.ctaFramework")}</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
