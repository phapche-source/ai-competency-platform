import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { Tabs } from "../tabs";

export async function generateMetadata() {
  return { title: `${(await getT()).t("acad.nav")} · V-THRIVE` };
}

export default async function FrameworkLayout({ children }: { children: React.ReactNode }) {
  await requireRole(STAFF_ROLES);
  const { t } = await getT();
  const at = (p: string) => `/quan-tri/khung${p}`;
  return (
    <div>
      <Tabs label={t("acad.nav")} items={[
        { href: at(""), label: t("acad.mx.tab") }, { href: at("/chuan-dau-ra"), label: t("acad.out.tab") }, { href: at("/minh-chung"), label: t("acad.cl.tab") },
        { href: at("/danh-muc"), label: t("acad.cat.tab") }, { href: at("/phien-ban"), label: t("acad.ver.tab") }, { href: at("/thay-doi"), label: t("acad.cr.tab") },
        { href: at("/ra-soat"), label: t("acad.rv.tab") }, { href: at("/khung-ngoai"), label: t("acad.ext.tab") }, { href: at("/thuat-ngu"), label: t("acad.gl.tab") },
      ]} />
      {children}
    </div>
  );
}
