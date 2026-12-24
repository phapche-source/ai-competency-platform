import Link from "next/link";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { getT } from "@/i18n/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole(STAFF_ROLES);
  const { t } = await getT();
  return (
    <div className="grid gap-6 md:grid-cols-[200px_1fr]">
      <aside className="space-y-1 text-sm">
        <p className="mb-2 text-xs font-semibold uppercase text-slate-400">{t("admin.section")}</p>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri">{t("admin.overview")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/ngan-hang">{t("admin.bank")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/ngan-hang/nhap">{t("admin.import")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/ai-ra-de">{t("admin.ai")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/duyet-cau">{t("admin.review")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/de-thi">{t("admin.forms")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/giam-sat">{t("admin.proctoring")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/phan-cong">{t("rp.nav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/cham-thi">{t("adm.rtNav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/ket-luan">{t("adm.dcNav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/tong-hop">{t("sum.nav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/bao-ve">{t("adm.dfNav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/thanh-toan">{t("fin.nav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/don-vi">{t("ops.nav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/check-in">{t("ci.nav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri#cam-ket">{t("dc.nav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/luu-tru-anh">{t("ret.nav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/tin-tuc">{t("news.admNav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/ngon-ngu">{t("tl.nav")}</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/nguoi-dung">{t("admin.users")}</Link>
      </aside>
      <div>{children}</div>
    </div>
  );
}
