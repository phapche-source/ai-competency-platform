import type { Metadata } from "next";
import Link from "next/link";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { getSessionUser, hasAnyRole, STAFF_ROLES } from "@/lib/auth";
import { signOut } from "@/app/dang-nhap/actions";

const font = Be_Vietnam_Pro({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "V-THRIVE · Đánh giá năng lực AI",
  description: "Hệ thống đánh giá và chứng nhận năng lực AI theo khung V-THRIVE 1.2 (USAII) — AIVAC Việt Nam",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser().catch(() => null);
  return (
    <html lang="vi">
      <body className={font.className}>
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
            <Link href="/" className="text-lg font-bold text-[var(--brand)]">V-THRIVE</Link>
            <nav className="flex gap-4 text-sm text-slate-600">
              <Link href="/khung" className="hover:text-slate-900">Khung năng lực</Link>
              <Link href="/thi" className="hover:text-slate-900">Thi lý thuyết</Link>
              {user && <Link href="/ket-qua" className="hover:text-slate-900">Kết quả của tôi</Link>}
              {hasAnyRole(user, STAFF_ROLES) && <Link href="/quan-tri" className="hover:text-slate-900">Quản trị</Link>}
            </nav>
            <div className="ml-auto text-sm">
              {user ? (
                <form action={signOut} className="flex items-center gap-3">
                  <span className="text-slate-500">{user.email}</span>
                  <button className="btn-ghost">Đăng xuất</button>
                </form>
              ) : (
                <Link href="/dang-nhap" className="btn">Đăng nhập</Link>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
          AIVAC Việt Nam · Khung V-THRIVE 1.2 của Viện Trí tuệ nhân tạo Hoa Kỳ (USAII)
        </footer>
      </body>
    </html>
  );
}
