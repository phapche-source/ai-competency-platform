import Link from "next/link";
import { notFound } from "next/navigation";
import { vnDate } from "@/components/fields";
import { Md } from "@/components/learn/md";
import { PageBanner } from "@/components/page-banner";
import { Bars } from "@/components/report/charts";
import { getT } from "@/i18n/server";
import { rpc } from "@/lib/rpc";
import { inLang, publicDocs, type Spec } from "@/lib/site/docs";

export default async function Page({ params }: { params: Promise<{ nhom: string }> }) {
  const fw = (await params).nhom.toUpperCase();
  if (!/^F[1-6]$/.test(fw)) notFound();
  const [{ t, locale }, docs, { data: s }] = await Promise.all([getT(), publicDocs("SPEC", fw), rpc<Spec>("app_public_spec", { p_framework: fw })]);
  const d = docs[0];
  return (
    <>
      <PageBanner label={fw} title={d ? inLang(locale, d.title_vi, d.title_en) : `${t("pub.spec")}: ${fw}`} />
      <div className="mx-auto max-w-4xl space-y-6">
        {!d ? <p className="card text-slate-600">{t("pub.soon")}</p> : <>
          <article className="card"><Md text={inLang(locale, d.body_vi, d.body_en)} /></article>
          {s && <div className="grid gap-6 md:grid-cols-2">
            <section className="card space-y-3"><h2 className="font-semibold">{t("pub.facts")}</h2><p className="text-lg">{t("pub.items", { n: s.items })} · {t("pub.minutes", { n: s.minutes })}</p><p className="text-xs text-slate-500">{t("pub.domains")}</p><Bars rows={(s.domains ?? []).map((x) => ({ label: t("pub.domain", { d: x.domain }), value: Number(x.n) }))} /></section>
            <div className="space-y-6">
              <section className="card space-y-2"><h2 className="font-semibold">{t("pub.bands")}</h2><ul className="space-y-1 text-sm">{(s.bands ?? []).map((b) => <li key={b.level}>{t("pub.bandRow", { n: Number(b.min), l: b.level })}</li>)}</ul></section>
              <section className="card space-y-2"><h2 className="font-semibold">{t("pub.levels")}</h2>
                <table className="tbl"><thead><tr><th>{t("pub.level")}</th>{locale === "vi" && <th>{t("pub.duration")}</th>}<th>{t("pub.pass")}</th></tr></thead><tbody>{(s.levels ?? []).map((l) => <tr key={l.level}><td>{l.level}</td>{locale === "vi" && <td>{l.duration}</td>}<td>{l.pass === null ? "—" : t("pub.over", { n: Number(l.pass) })}</td></tr>)}</tbody></table>
              </section>
            </div>
          </div>}
          <p className="text-sm text-slate-500">{t("pub.provisional")} {t("pub.version", { v: d.version, d: vnDate(d.published_at) })}.</p>
        </>}
        <div className="flex flex-wrap gap-3"><Link href={`/de-mau?nhom=${fw}`} className="btn-ghost">{t("pub.samples")}</Link><Link href="/dang-ky-thi" className="btn">{t("pub.register")}</Link></div>
      </div>
    </>
  );
}
