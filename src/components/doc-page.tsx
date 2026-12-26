import { Md } from "@/components/learn/md";
import { PageBanner } from "@/components/page-banner";
import { vnDate } from "@/components/fields";
import { getT } from "@/i18n/server";
import { inLang, publicDocs, type DocKind } from "@/lib/site/docs";

/** A public page made of the published documents of one kind (handbook, regulations). */
export async function DocPage({ kind, title }: { kind: DocKind; title: "pub.handbook" | "pub.rules" }) {
  const [{ t, locale }, docs] = await Promise.all([getT(), publicDocs(kind)]);
  return (
    <>
      <PageBanner label={t("pub.nav")} title={t(title)} />
      <div className="mx-auto max-w-3xl space-y-8">
        {!docs.length && <p className="card text-slate-600">{t("pub.soon")}</p>}
        {docs.map((d) => (
          <article key={d.slug} className="card space-y-3">
            {docs.length > 1 && <h2 className="text-xl font-bold">{inLang(locale, d.title_vi, d.title_en)}</h2>}
            <Md text={inLang(locale, d.body_vi, d.body_en)} />
            <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">{t("pub.version", { v: d.version, d: vnDate(d.published_at) })}</p>
          </article>
        ))}
      </div>
    </>
  );
}
