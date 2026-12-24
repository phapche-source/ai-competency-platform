import Link from "next/link";
import { notFound } from "next/navigation";
import { pickLang } from "@/i18n/config";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getNews } from "@/lib/news/store";
import { fmtDate } from "@/components/news-card";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { locale }] = await Promise.all([params, getT()]);
  const n = await getNews(id);
  return n ? { title: `${pickLang(n.title, locale)} · AIVAC`, description: pickLang(n.summary, locale).slice(0, 200) } : {};
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { locale, t }] = await Promise.all([params, getT()]);
  const n = await getNews(id);
  if (!n) notFound();
  const body = pickLang(n.body ?? {}, locale);
  const source = n.source_name ?? "";
  return (
    <article className="mx-auto max-w-3xl space-y-5 py-6">
      <Link href="/tin-tuc" className="text-sm text-[var(--brand)]">{t("news.back")}</Link>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        {n.topic && <span className="rounded-full bg-[var(--sky)] px-2.5 py-0.5 font-semibold text-[var(--blue)]">{t(`news.topic.${n.topic}` as MessageKey)}</span>}
        <span>{n.kind === "AIVAC" ? "AIVAC" : source}</span>
        <span>· {fmtDate(n.published_at, locale)}</span>
      </div>
      <h1 className="text-3xl font-black leading-tight text-[var(--navy)] md:text-4xl">{pickLang(n.title, locale)}</h1>
      {n.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={n.image_url} alt="" referrerPolicy="no-referrer" className="w-full rounded-3xl object-cover shadow-lg" />
      )}
      {pickLang(n.summary, locale) && <p className="text-lg text-slate-700">{pickLang(n.summary, locale)}</p>}
      {body && body.split(/\n\s*\n/).map((p, i) => <p key={i} className="whitespace-pre-line leading-relaxed">{p}</p>)}
      {n.kind === "INTERNATIONAL" && n.source_url && (
        <div className="space-y-3 rounded-3xl bg-[var(--sky)] p-6">
          <a href={n.source_url} target="_blank" rel="noopener noreferrer" className="pill-blue">{t("news.readSource", { source })}</a>
          <p className="text-xs text-slate-500">{t("news.aiNote")}</p>
        </div>
      )}
    </article>
  );
}
