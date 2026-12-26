import type { Metadata } from "next";
import Link from "next/link";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { getSessionUser, hasAnyRole, STAFF_ROLES, VENUE_ROLES } from "@/lib/auth";
import { signOut } from "@/app/dang-nhap/actions";
import { I18nProvider } from "@/i18n/client";
import { BASE_SECTIONS, pickSections } from "@/i18n/sections";
import { PageErrorBoundary } from "@/components/page-error";
import { ScreenRefresher } from "@/components/screen-refresher";
import { getT } from "@/i18n/server";
import { LangSwitch } from "./lang-switch";
import { Logo, SiteHeader } from "./site-header";

const font = Be_Vietnam_Pro({ subsets: ["latin", "vietnamese"], weight: ["300", "400", "500", "600", "700", "800", "900"] });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.title"), description: t("meta.description") };
}

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [user, { locale, messages, t }] = await Promise.all([getSessionUser().catch(() => null), getT()]);
  return (
    <html lang={locale}>
      <body className={font.className}>
        <I18nProvider locale={locale} messages={pickSections(messages, BASE_SECTIONS)}>
          <ScreenRefresher />
          <SiteHeader
            menuLabel={t("nav.menu")}
            items={[
              { href: "/khung", label: t("nav.framework") },
              { href: "/khung-quoc-te", label: t("site.navIntl") },
              { href: "/nacat", label: t("nacat.nav") },
              { href: "/tin-tuc", label: t("site.navNews") },
              { href: "/thi", label: t("nav.theory") },
              ...(user ? [{ href: "/thuc-hanh", label: t("prac.nav") }] : []),
              ...(hasAnyRole(user, [...STAFF_ROLES, ...VENUE_ROLES]) ? [{ href: "/quan-tri", label: t("nav.admin"), strong: true }] : []),
            ]}
            account={user ? {
              email: user.email ?? "",
              menuLabel: t("acct.menu"), signedInLabel: t("acct.signedInAs"), logoutLabel: t("nav.logout"), logout: signOut,
              items: [
                { href: "/ho-so", label: t("profile.nav") },
                { href: "/hoc-tap", label: t("ln.nav") },
                { href: "/ket-qua", label: t("nav.results") },
                { href: "/chung-chi", label: t("cred.nav") },
                ...(hasAnyRole(user, ["PARTNER", "PARTNER_ADMIN", "PARTNER_STAFF"]) ? [{ href: "/doi-tac", label: t("pt.portal") }] : []),
                { href: "/nang-luc-so", label: t("nl.title") },
              ],
            } : null}
            login={{ href: "/dang-nhap", label: t("nav.login") }}
            cta={{ href: "/dang-ky-thi", label: t("book.nav") }}
            lang={<LangSwitch locale={locale} label={t("nav.language")} />}
          />
          <main className="mx-auto max-w-6xl px-4 py-8"><PageErrorBoundary>{children}</PageErrorBoundary></main>
          <footer className="mt-16 bg-[var(--ink)] text-white/70">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-3">
                <Logo size="lg" />
                <p className="text-sm">{t("site.footTagline")}</p>
              </div>
              <div className="space-y-2 text-sm">
                <p className="font-semibold text-white">{t("site.footExplore")}</p>
                <Link href="/khung" className="block hover:text-white">{t("nav.framework")}</Link>
                <Link href="/khung-quoc-te" className="block hover:text-white">{t("site.navIntl")}</Link>
                <Link href="/nacat" className="block hover:text-white">{t("nacat.nav")}</Link>
                <Link href="/nang-luc-so" className="block hover:text-white">{t("nl.title")}</Link>
                <Link href="/tin-tuc" className="block hover:text-white">{t("site.navNews")}</Link>
                <Link href="/doi-tac" className="block hover:text-white">{t("pt.portal")}</Link>
              </div>
              <div className="space-y-2 text-sm">
                <p className="font-semibold text-white">{t("site.footCandidates")}</p>
                <Link href="/dang-ky-thi" className="block hover:text-white">{t("book.nav")}</Link>
                <Link href="/thong-tin-thi" className="block hover:text-white">{t("pub.nav")}</Link>
                <Link href="/lich-thi" className="block hover:text-white">{t("pub.schedule")}</Link>
                <Link href="/cau-hoi-thuong-gap" className="block hover:text-white">{t("pub.faq")}</Link>
                <Link href="/thi" className="block hover:text-white">{t("nav.theory")}</Link>
                <Link href="/hoc-tap" className="block hover:text-white">{t("ln.nav")}</Link>
                <Link href="/xac-minh" className="block hover:text-white">{t("cred.verifyNav")}</Link>
              </div>
              <div className="space-y-2 text-sm">
                <p className="font-semibold text-white">{t("site.footContact")}</p>
                <p>{t("site.footCompany")}</p>
                <a href="mailto:admin@aivac.vn" className="block hover:text-white">admin@aivac.vn</a>
                <a href="tel:0786751313" className="block hover:text-white">0786 751 313</a>
                <a href="https://aivac.vn" target="_blank" rel="noopener noreferrer" className="block hover:text-white">{t("site.footMain")} ↗</a>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 border-t border-white/10 py-4 text-center text-xs text-white/50">
              <span>© 2026 · {t("footer")}</span>
              <Link href="/dieu-khoan" className="hover:text-white">{t("legal.termsTitle")}</Link>
              <Link href="/chinh-sach-bao-mat" className="hover:text-white">{t("legal.privacyTitle")}</Link>
            </div>
          </footer>
        </I18nProvider>
      </body>
    </html>
  );
}
