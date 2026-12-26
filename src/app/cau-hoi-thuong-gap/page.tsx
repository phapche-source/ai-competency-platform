import { Md } from "@/components/learn/md";
import { PageBanner } from "@/components/page-banner";
import { getT } from "@/i18n/server";
import { inLang, publicDocs } from "@/lib/site/docs";

export async function generateMetadata() { return { title: `${(await getT()).t("pub.faq")} · AIVAC` }; }

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const [{ t, locale }, docs] = await Promise.all([getT(), publicDocs("FAQ")]);
  const words = plain(q).split(/\s+/).filter(Boolean);
  const shown = docs.map((d) => ({ slug: d.slug, title: inLang(locale, d.title_vi, d.title_en), body: inLang(locale, d.body_vi, d.body_en) })).filter((d) => { const s = plain(`${d.title} ${d.body}`); return words.every((w) => s.includes(w)); });
  return (
    <>
      <PageBanner label={t("pub.nav")} title={t("pub.faq")} />
      <div className="mx-auto max-w-3xl space-y-4">
        {!docs.length ? <p className="card text-slate-600">{t("pub.soon")}</p> : <form method="get" className="flex gap-2"><input name="q" defaultValue={q} aria-label={t("pub.search")} placeholder={t("pub.search")} className="input" /><button className="btn shrink-0">{t("pub.filter")}</button></form>}
        {shown.map((d) => <details key={d.slug} id={d.slug} open={words.length > 0} className="card scroll-mt-24"><summary className="cursor-pointer font-semibold">{d.title}</summary><div className="mt-3"><Md text={d.body} /></div></details>)}
        <p className="text-sm text-slate-600">{t("pub.ask")}</p>
      </div>
    </>
  );
}
