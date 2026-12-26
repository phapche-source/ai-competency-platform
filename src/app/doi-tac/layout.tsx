import { AdminNav } from "@/app/quan-tri/admin-nav";
import { PageErrorBoundary } from "@/components/page-error";
import type { MessageKey } from "@/i18n/config";
import { Messages } from "@/i18n/sections";
import { getT } from "@/i18n/server";
import { partnerMe } from "@/lib/partner/me";

const NAV: { href: string; label: MessageKey }[] = [
  { href: "/doi-tac", label: "pt.navHome" }, { href: "/doi-tac/lop", label: "pt.navClasses" }, { href: "/doi-tac/dang-ky", label: "pt.navRegister" },
  { href: "/doi-tac/kiem-tra", label: "pt.navFiles" }, { href: "/doi-tac/dong-y", label: "pt.navConsent" }, { href: "/doi-tac/thanh-toan", label: "pt.navPay" },
  { href: "/doi-tac/bao-cao", label: "pt.navReport" },
  { href: "/doi-tac/diem-thi", label: "pt.navCenters" }, { href: "/doi-tac/ho-so", label: "pt.navProfile" }, { href: "/doi-tac/nguoi-dung", label: "pt.navPeople" }, { href: "/doi-tac/nhan-dien", label: "pt.navBrand" },
];

export async function generateMetadata() {
  return { title: `${(await getT()).t("pt.portal")} · V-THRIVE` };
}

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  const [me, { t }] = await Promise.all([partnerMe(), getT()]);
  return (
    <Messages sections={["acct", "auth", "common", "legal", "nav", "sys", "pt", "desk", "ops", "rpt"]}>
      {me?.org ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          <AdminNav title={t("pt.portal")} items={NAV.map((n) => ({ href: n.href, label: t(n.label) }))} />
          <div className="space-y-4"><p className="text-sm font-semibold text-[var(--navy)]">{me.org.name}</p><PageErrorBoundary>{children}</PageErrorBoundary></div>
        </div>
      ) : children}
    </Messages>
  );
}
