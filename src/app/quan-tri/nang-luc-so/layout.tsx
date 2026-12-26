import { getSessionUser, hasAnyRole, requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { ANY_ROLE, BANK_VIEW, EVENT_VIEW, HOME_ROLES, RATE, REPORT_VIEW, RESULT_VIEW } from "./shared";
import { Tabs } from "./tabs";

const TABS: [string, string, string[]][] = [
  ["", "home", HOME_ROLES], ["/cau-hoi", "items", BANK_VIEW], ["/thuc-hanh", "tasks", BANK_VIEW], ["/ma-tran", "blueprints", BANK_VIEW], ["/dot", "events", EVENT_VIEW],
  ["/cham", "marking", RATE], ["/ket-qua", "results", RESULT_VIEW], ["/bao-cao", "reports", REPORT_VIEW],
];

export async function generateMetadata() {
  return { title: `${(await getT()).t("nlm.title")} · AIVAC` };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireRole(ANY_ROLE);
  const [{ t }, user] = await Promise.all([getT(), getSessionUser()]);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t("nlm.title")}</h1>
      <Tabs items={TABS.filter(([, , roles]) => hasAnyRole(user, roles)).map(([path, key]) => ({ href: `/quan-tri/nang-luc-so${path}`, label: t(`nlm.tabs.${key}` as MessageKey) }))} />
      {children}
    </div>
  );
}
