import Link from "next/link";
import { pickLang } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { loadFramework } from "@/lib/framework";

export default async function Home() {
  const [fw, { locale, t }] = await Promise.all([loadFramework(), getT()]);
  const other = locale === "vi" ? "en" : "vi";
  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-[var(--brand)] px-8 py-12 text-white">
        <p className="text-sm uppercase tracking-wider opacity-80">{t("home.kicker")}</p>
        <h1 className="mt-2 text-3xl font-bold">{t("home.title")}</h1>
        <p className="mt-3 max-w-2xl opacity-90">{t("home.lead")}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/dang-ky-thi" className="inline-block rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[var(--brand)]">{t("book.cta")}</Link>
          <Link href="/khung" className="inline-block rounded-lg border border-white/60 px-4 py-2 text-sm font-semibold text-white">{t("home.cta")}</Link>
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">{t("home.populations")}</h2>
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

      <section className="grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="font-semibold">{t("home.stage1")}</h2>
          <p className="mt-2 text-sm text-slate-600">{t("home.stage1Text")}</p>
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
          <h2 className="font-semibold">{t("home.stage2")}</h2>
          <p className="mt-2 text-sm text-slate-600">{t("home.stage2Text")}</p>
          <table className="tbl mt-3">
            <thead><tr><th>{t("home.level")}</th><th>{t("home.certificate")}</th><th>{t("home.pass")}</th></tr></thead>
            <tbody>
              {fw.practical.map((s) => {
                const [main, sub] = locale === "vi" ? [s.titleVi, s.titleEn] : [s.titleEn || s.titleVi, s.titleVi];
                return (
                  <tr key={s.level}><td>{s.level}</td><td>{main} <span className="text-slate-400">({sub})</span></td><td>{s.passPct != null ? `${s.passPct}%` : "—"}</td></tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
