import type { Metadata } from "next";
import Link from "next/link";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { getSessionUser, hasAnyRole, STAFF_ROLES } from "@/lib/auth";
import { signOut } from "@/app/dang-nhap/actions";
import { I18nProvider } from "@/i18n/client";
import { getT } from "@/i18n/server";
import { LangSwitch } from "./lang-switch";

const font = Be_Vietnam_Pro({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"] });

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
        <I18nProvider locale={locale} messages={messages}>
          <header className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
              <Link href="/" className="text-lg font-bold text-[var(--brand)]">AIVAC</Link>
              <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                <Link href="/khung" className="hover:text-slate-900">{t("nav.framework")}</Link>
                <Link href="/khung-quoc-te" className="hover:text-slate-900">{t("site.navIntl")}</Link>
                <Link href="/tin-tuc" className="hover:text-slate-900">{t("site.navNews")}</Link>
                <Link href="/dang-ky-thi" className="font-medium text-[var(--brand)] hover:text-slate-900">{t("book.nav")}</Link>
                <Link href="/thi" className="hover:text-slate-900">{t("nav.theory")}</Link>
                {user && <Link href="/thuc-hanh" className="hover:text-slate-900">{t("prac.nav")}</Link>}
                {user && <Link href="/ho-so" className="hover:text-slate-900">{t("profile.nav")}</Link>}
                {user && <Link href="/ket-qua" className="hover:text-slate-900">{t("nav.results")}</Link>}
                {user && <Link href="/chung-chi" className="hover:text-slate-900">{t("cred.nav")}</Link>}
                {hasAnyRole(user, STAFF_ROLES) && <Link href="/quan-tri" className="hover:text-slate-900">{t("nav.admin")}</Link>}
              </nav>
              <div className="ml-auto flex items-center gap-3 text-sm">
                <LangSwitch locale={locale} label={t("nav.language")} />
                {user ? (
                  <form action={signOut} className="flex items-center gap-3">
                    <span className="hidden text-slate-500 sm:inline">{user.email}</span>
                    <button className="btn-ghost">{t("nav.logout")}</button>
                  </form>
                ) : (
                  <Link href="/dang-nhap" className="btn">{t("nav.login")}</Link>
                )}
              </div>
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
          <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">{t("footer")} · <Link href="/xac-minh" className="underline">{t("cred.verifyNav")}</Link></footer>
        </I18nProvider>
      </body>
    </html>
  );
}
