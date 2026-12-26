import Link from "next/link";
import { Badge, FRAMEWORKS } from "@/components/fields";
import { Md } from "@/components/learn/md";
import { PageBanner } from "@/components/page-banner";
import { getT } from "@/i18n/server";
import { rpc } from "@/lib/rpc";
import { inLang, publicDocs, type Sample } from "@/lib/site/docs";

export async function generateMetadata() { return { title: `${(await getT()).t("pub.samples")} · AIVAC` }; }

export default async function Page({ searchParams }: { searchParams: Promise<{ nhom?: string }> }) {
  const q = (await searchParams).nhom;
  const fw = q && /^F[1-6]$/.test(q) ? q : undefined;
  const [{ t, locale }, tasks, samples] = await Promise.all([getT(), publicDocs("SAMPLE_TASK", fw), rpc<Sample[]>("app_public_samples", { p_framework: fw ?? null })]);
  return (
    <>
      <PageBanner label={t("pub.nav")} title={t("pub.samples")} lead={t("pub.samplesLead")} />
      <div className="mx-auto max-w-3xl space-y-8">
        <nav className="flex flex-wrap gap-2 text-sm">{[{ value: "", label: t("pub.all") }, ...FRAMEWORKS].map((f) => <Link key={f.value} href={f.value ? `/de-mau?nhom=${f.value}` : "/de-mau"} aria-current={(fw ?? "") === f.value ? "page" : undefined} className={(fw ?? "") === f.value ? "btn" : "btn-ghost"}>{f.label}</Link>)}</nav>
        <section className="space-y-4"><h2 className="text-xl font-bold text-[var(--navy)]">{t("pub.questions")}</h2>
          {!samples.data?.length && <p className="card text-slate-600">{t("pub.soon")}</p>}
          {(samples.data ?? []).map((s, i) => (
            <article key={s.id} className="card space-y-3">
              <h3 className="font-semibold">{i + 1}. {inLang(locale, s.stem_vi, s.stem_en)} <Badge>{t("pub.domain", { d: s.domain })}</Badge></h3>
              <ul className="space-y-1.5 text-sm">{s.options.map((o) => <li key={o.key}><b>{o.key}.</b> {inLang(locale, o.vi, o.en)}</li>)}</ul>
              <details className="text-sm"><summary className="cursor-pointer font-medium text-[var(--brand)]">{t("pub.showKey")}</summary><p className="mt-2"><b>{t("pub.key", { k: s.answer_key })}.</b> {inLang(locale, s.explain_vi ?? "", s.explain_en)}</p></details>
            </article>))}
        </section>
        <section className="space-y-4"><h2 className="text-xl font-bold text-[var(--navy)]">{t("pub.tasks")}</h2>
          {!tasks.length && <p className="card text-slate-600">{t("pub.soon")}</p>}
          {tasks.map((d) => <details key={d.slug} className="card"><summary className="cursor-pointer font-semibold">{d.framework_code && <Badge>{d.framework_code}</Badge>} {inLang(locale, d.title_vi, d.title_en)}</summary><div className="mt-3"><Md text={inLang(locale, d.body_vi, d.body_en)} /></div></details>)}
        </section>
      </div>
    </>
  );
}
