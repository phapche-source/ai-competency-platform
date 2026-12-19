import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { listNews } from "@/lib/news/store";
import { NewsCard } from "@/components/news-card";

const PAGE = 12;
const TABS = [
  { key: "", kind: null, label: "news.all" },
  { key: "quoc-te", kind: "INTERNATIONAL", label: "news.intl" },
  { key: "aivac", kind: "AIVAC", label: "news.aivac" },
] as const;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("news.title")} · AIVAC` };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ loai?: string; trang?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.find((x) => x.key === (sp.loai ?? "")) ?? TABS[0];
  const page = Math.max(1, Number(sp.trang) || 1);
  const [{ locale, t }, news] = await Promise.all([getT(), listNews(tab.kind, PAGE, (page - 1) * PAGE)]);
  const href = (p: number) => `/tin-tuc?${new URLSearchParams({ ...(tab.key ? { loai: tab.key } : {}), ...(p > 1 ? { trang: String(p) } : {}) })}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t("news.title")}</h1>
        <p className="mt-2 text-slate-600">{t("news.lead")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((x) => (
          <Link key={x.key} href={x.key ? `/tin-tuc?loai=${x.key}` : "/tin-tuc"} className={x.key === tab.key ? "btn" : "btn-ghost"}>{t(x.label)}</Link>
        ))}
      </div>
      {news.items.length === 0 ? (
        <p className="card text-sm text-slate-500">{t("news.empty")}</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {news.items.map((n) => (
            <NewsCard key={n.id} n={n} locale={locale} pinnedLabel={t("news.pinned")}
              topicLabel={n.topic ? t(`news.topic.${n.topic}` as MessageKey) : undefined} />
          ))}
        </div>
      )}
      <div className="flex justify-between text-sm">
        {page > 1 ? <Link href={href(page - 1)} className="btn-ghost">{t("news.prev")}</Link> : <span />}
        {page * PAGE < news.total ? <Link href={href(page + 1)} className="btn-ghost">{t("news.next")}</Link> : <span />}
      </div>
    </div>
  );
}
