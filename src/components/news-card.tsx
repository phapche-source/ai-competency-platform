import Link from "next/link";
import { pickLang, type Locale } from "@/i18n/config";
import type { NewsItem } from "@/lib/news/store";

export function fmtDate(iso: string, locale: Locale) {
  return new Date(iso).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
}

const FALLBACK = ["/site/circuit-dark.webp", "/site/meeting.webp", "/site/hero.webp", "/site/auditorium.webp", "/site/exam-room.webp", "/site/office.webp"];
function fallbackImage(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length];
}

export function NewsCard({ n, locale, topicLabel, pinnedLabel }: { n: NewsItem; locale: Locale; topicLabel?: string; pinnedLabel?: string }) {
  const summary = pickLang(n.summary, locale);
  return (
    <Link href={`/tin-tuc/${n.id}`} className="lift group flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
      <div className="relative h-44 overflow-hidden bg-gradient-to-br from-[#001a4d] to-[#0052cc]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={n.image_url ?? fallbackImage(n.id)} alt="" loading="lazy" referrerPolicy="no-referrer"
          className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${n.image_url ? "" : "opacity-55"}`} />
        {!n.image_url && <span className="absolute bottom-3 left-4 text-lg font-black text-white/90">{n.kind === "AIVAC" ? "AIVAC" : n.source_name}</span>}
        {n.pinned && pinnedLabel && <span className="absolute left-3 top-3 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-amber-950">{pinnedLabel}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {topicLabel && <span className="rounded-full bg-[var(--sky)] px-2.5 py-0.5 font-semibold text-[var(--blue)]">{topicLabel}</span>}
          <span>{n.kind === "AIVAC" ? "AIVAC" : n.source_name}</span>
          <span>· {fmtDate(n.published_at, locale)}</span>
        </div>
        <h3 className="font-bold leading-snug text-[var(--navy)] group-hover:text-[var(--blue)]">{pickLang(n.title, locale)}</h3>
        {summary && <p className="line-clamp-3 text-sm text-slate-600">{summary}</p>}
      </div>
    </Link>
  );
}
