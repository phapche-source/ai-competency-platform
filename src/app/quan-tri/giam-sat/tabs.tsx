import Link from "next/link";
import { getT } from "@/i18n/server";

const TABS = [["", "ew.tabAll"], ["/truc-tiep", "ew.tabLive"], ["/nap-bai", "ew.tabOffline"]] as const;

export async function WatchTabs({ on }: { on: (typeof TABS)[number][0] }) {
  const { t } = await getT();
  return (
    <nav className="flex flex-wrap gap-2 text-sm">
      {TABS.map(([path, label]) => <Link key={path} href={`/quan-tri/giam-sat${path}`} aria-current={on === path ? "page" : undefined} className={on === path ? "btn" : "btn-ghost"}>{t(label)}</Link>)}
    </nav>
  );
}
