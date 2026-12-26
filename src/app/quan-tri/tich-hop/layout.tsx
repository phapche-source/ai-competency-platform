import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { SubNav } from "../sub-nav";
import { API_ADMIN, API_VIEW, LEARNER_ROLES } from "./shared";

const TABS: { href: string; label: MessageKey; roles: string[] }[] = [
  { href: "/quan-tri/tich-hop", label: "ig.keyTab", roles: API_VIEW },
  { href: "/quan-tri/tich-hop/ket-noi", label: "ig.hookTab", roles: API_ADMIN },
  { href: "/quan-tri/tich-hop/hoc-vien", label: "ig.lnTab", roles: LEARNER_ROLES },
  { href: "/quan-tri/tich-hop/du-lieu", label: "ig.dsTab", roles: API_VIEW },
  { href: "/quan-tri/tich-hop/tai-lieu", label: "ig.docTab", roles: API_VIEW },
];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(API_VIEW);
  const { t } = await getT();
  return <div className="space-y-5"><SubNav items={TABS.filter((x) => hasAnyRole(user, x.roles)).map((x) => ({ href: x.href, label: t(x.label) }))} />{children}</div>;
}
