import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { SubNav } from "../sub-nav";

const TABS: { href: string; label: MessageKey }[] = [
  { href: "/quan-tri/bao-mat", label: "sx.mfaTab" },
  { href: "/quan-tri/bao-mat/quyen", label: "sx.acTab" },
  { href: "/quan-tri/bao-mat/tach-nhiem", label: "sx.sdTab" },
  { href: "/quan-tri/bao-mat/ra-soat", label: "sx.rvTab" },
  { href: "/quan-tri/bao-mat/su-co", label: "sx.icTab" },
  { href: "/quan-tri/bao-mat/khoi-phuc", label: "sx.rcTab" },
  { href: "/quan-tri/bao-mat/khoa", label: "sx.scTab" },
];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return <div className="space-y-5"><SubNav items={TABS.map((x) => ({ href: x.href, label: t(x.label) }))} />{children}</div>;
}
