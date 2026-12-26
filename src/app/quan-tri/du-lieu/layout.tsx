import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { SubNav } from "../sub-nav";

const TABS: { href: string; label: MessageKey }[] = [
  { href: "/quan-tri/du-lieu", label: "sx.rqTab" },
  { href: "/quan-tri/du-lieu/phan-loai", label: "sx.dcTab" },
  { href: "/quan-tri/du-lieu/luu-tru", label: "sx.rtTab" },
  { href: "/quan-tri/du-lieu/giu", label: "sx.hdTab" },
  { href: "/quan-tri/du-lieu/tuan-thu", label: "sx.cpTab" },
];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return <div className="space-y-5"><SubNav items={TABS.map((x) => ({ href: x.href, label: t(x.label) }))} />{children}</div>;
}
