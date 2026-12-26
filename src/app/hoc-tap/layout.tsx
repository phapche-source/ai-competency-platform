import Link from "next/link";
import { redirect } from "next/navigation";
import { BASE_SECTIONS, Messages } from "@/i18n/sections";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";

export async function generateMetadata() {
  return { title: `${(await getT()).t("ln.title")} · V-THRIVE` };
}

export default async function LearnLayout({ children }: { children: React.ReactNode }) {
  const [user, { t }] = await Promise.all([getSessionUser(), getT()]);
  if (!user) redirect("/dang-nhap?next=/hoc-tap");
  return (
    <Messages sections={[...BASE_SECTIONS, "ln", "desk"]}>
      <nav className="mb-6 flex flex-wrap gap-2 text-sm">
        <Link className="btn-ghost" href="/hoc-tap">{t("ln.nav")}</Link><Link className="btn-ghost" href="/hoc-tap/ho-so">{t("ln.pf")}</Link><Link className="btn-ghost" href="/hoc-tap/cong-nhan">{t("ln.rpl")}</Link>
      </nav>
      {children}
    </Messages>
  );
}
