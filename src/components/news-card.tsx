import Link from "next/link";
import { pickLang, type Locale } from "@/i18n/config";
import type { NewsItem } from "@/lib/news/store";

export function fmtDate(iso: string, locale: Locale) {
  return new Date(iso).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
}

export function NewsCard({ n, locale, topicLabel, pinnedLabel }: { n: NewsItem; locale: Locale; topicLabel?: string; pinnedLabel?: string }) {
  const summary = pickLang(n.summary, locale);
  return (
    <Link href={`/tin-tuc/${n.id}`} className="card group flex flex-col gap-2 hover:border-[var(--brand)]">
      {n.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={n.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="-mx-5 -mt-5 mb-1 h-40 w-[calc(100%+2.5rem)] rounded-t-xl object-cover" />
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        {n.pinned && pinnedLabel && <span className="badge bg-amber-100 text-amber-800">{pinnedLabel}</span>}
        {topicLabel && <span className="badge">{topicLabel}</span>}
        <span>{n.kind === "AIVAC" ? "AIVAC" : n.source_name}</span>
        <span>· {fmtDate(n.published_at, locale)}</span>
      </div>
      <h3 className="font-semibold leading-snug group-hover:text-[var(--brand)]">{pickLang(n.title, locale)}</h3>
      {summary && <p className="line-clamp-3 text-sm text-slate-600">{summary}</p>}
    </Link>
  );
}
