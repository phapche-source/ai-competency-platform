import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { Tabs } from "../tabs";

export async function generateMetadata() {
  return { title: `${(await getT()).t("acad.bp.nav")} · V-THRIVE` };
}

export default async function BlueprintLayout({ children }: { children: React.ReactNode }) {
  await requireRole(STAFF_ROLES);
  const { t } = await getT();
  const at = (p: string) => `/quan-tri/ma-tran${p}`;
  return (
    <div>
      <div className="print:hidden"><Tabs label={t("acad.bp.nav")} items={[{ href: at(""), label: t("acad.bp.tab") }, { href: at("/so-de"), label: t("acad.cmp.tab") }, { href: at("/san-pham"), label: t("acad.pr.tab") }, { href: at("/cau-hinh"), label: t("acad.cfg.tab") }]} /></div>
      {children}
    </div>
  );
}
