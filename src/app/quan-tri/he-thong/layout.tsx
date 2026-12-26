import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { SubNav } from "../sub-nav";
import { CHECK_ROLES, EMAIL_ROLES, REF_ROLES, SYSTEM_ROLES, SYSTEM_VIEW } from "./shared";

const TABS: { href: string; label: MessageKey; roles: string[] }[] = [
  { href: "/quan-tri/he-thong", label: "sy.mdTab", roles: SYSTEM_ROLES },
  { href: "/quan-tri/he-thong/viec-nen", label: "sy.jbTab", roles: SYSTEM_ROLES },
  { href: "/quan-tri/he-thong/mau-email", label: "sy.emTab", roles: EMAIL_ROLES },
  { href: "/quan-tri/he-thong/danh-muc", label: "sy.rfTab", roles: REF_ROLES },
  { href: "/quan-tri/he-thong/kiem-tra", label: "sy.ckTab", roles: CHECK_ROLES },
];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(SYSTEM_VIEW);
  const { t } = await getT();
  return <div className="space-y-5"><SubNav items={TABS.filter((x) => hasAnyRole(user, x.roles)).map((x) => ({ href: x.href, label: t(x.label) }))} />{children}</div>;
}
