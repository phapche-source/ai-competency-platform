import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { Tabs } from "../tabs";

export async function generateMetadata() {
  return { title: `${(await getT()).t("acad.bk.nav")} · V-THRIVE` };
}

export default async function BankToolsLayout({ children }: { children: React.ReactNode }) {
  await requireRole(STAFF_ROLES);
  const { t } = await getT();
  const at = (p: string) => `/quan-tri/kho-cau${p}`;
  return (
    <div>
      <Tabs label={t("acad.bk.nav")} items={[
        { href: at(""), label: t("acad.bk.tab") }, { href: at("/soan"), label: t("acad.bk.compose") }, { href: at("/ngu-lieu"), label: t("acad.src.tab") }, { href: at("/van-dap"), label: t("acad.vv.tab") }, { href: at("/cau-trung"), label: t("acad.dp.tab") },
        { href: at("/nhap-lo"), label: t("acad.im.tab") }, { href: at("/xuat"), label: t("acad.xp.tab") }, { href: at("/cau-lo"), label: t("acad.lk.tab") }, { href: at("/thong-ke"), label: t("acad.stat.tab") }, { href: at("/qua-han"), label: t("acad.qu.tab") },
      ]} />
      {children}
    </div>
  );
}
