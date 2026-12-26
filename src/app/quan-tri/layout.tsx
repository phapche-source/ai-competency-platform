import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { Messages } from "@/i18n/sections";
import { PageErrorBoundary } from "@/components/page-error";
import { getT } from "@/i18n/server";
import { AdminNav } from "./admin-nav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole(STAFF_ROLES);
  const { t } = await getT();
  const items = [
    { href: "/quan-tri", label: t("admin.overview") },
    { href: "/quan-tri/ngan-hang", label: t("admin.bank") },
    { href: "/quan-tri/ngan-hang/nhap", label: t("admin.import") },
    { href: "/quan-tri/ai-ra-de", label: t("admin.ai") },
    { href: "/quan-tri/duyet-cau", label: t("admin.review") },
    { href: "/quan-tri/de-thi", label: t("admin.forms") },
    { href: "/quan-tri/giam-sat", label: t("admin.proctoring") },
    { href: "/quan-tri/phan-cong", label: t("rp.nav") },
    { href: "/quan-tri/cham-thi", label: t("adm.rtNav") },
    { href: "/quan-tri/ket-luan", label: t("adm.dcNav") },
    { href: "/quan-tri/tong-hop", label: t("sum.nav") },
    { href: "/quan-tri/bao-ve", label: t("adm.dfNav") },
    { href: "/quan-tri/thanh-toan", label: t("fin.nav") },
    { href: "/quan-tri/don-vi", label: t("ops.nav") },
    { href: "/quan-tri/check-in", label: t("ci.nav") },
    { href: "/quan-tri#cam-ket", label: t("dc.nav") },
    { href: "/quan-tri/luu-tru-anh", label: t("ret.nav") },
    { href: "/quan-tri/tin-tuc", label: t("news.admNav") },
    { href: "/quan-tri/ngon-ngu", label: t("tl.nav") },
    { href: "/quan-tri/nguoi-dung", label: t("admin.users") },
  ];
  return (
    <Messages sections="all">
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <AdminNav title={t("admin.section")} items={items} />
      <div><PageErrorBoundary>{children}</PageErrorBoundary></div>
    </div>
    </Messages>
  );
}
