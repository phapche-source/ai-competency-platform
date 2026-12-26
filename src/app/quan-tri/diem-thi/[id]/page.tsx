import Link from "next/link";
import { notFound } from "next/navigation";
import { findCenter } from "@/components/partner/center-list";
import { CenterPanel } from "@/components/partner/center-panel";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { PARTNER_ROLES } from "../../don-vi/shared";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(PARTNER_ROLES);
  const [{ t }, c] = await Promise.all([getT(), findCenter((await params).id)]);
  if (!c) notFound();
  return <div className="space-y-4"><Link href="/quan-tri/diem-thi" className="text-sm text-[var(--brand)]">← {t("pt.cListTitle")}</Link><CenterPanel c={c} area="admin" canEdit /></div>;
}
