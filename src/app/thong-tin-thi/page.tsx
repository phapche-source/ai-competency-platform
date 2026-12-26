import Link from "next/link";
import { PageBanner } from "@/components/page-banner";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { inLang, publicDocs } from "@/lib/site/docs";

export async function generateMetadata() { return { title: `${(await getT()).t("pub.title")} · AIVAC` }; }

const LINKS: { href: string; label: MessageKey; lead?: MessageKey }[] = [
  { href: "/de-mau", label: "pub.samples", lead: "pub.samplesLead" }, { href: "/lich-thi", label: "pub.schedule", lead: "pub.scheduleLead" },
  { href: "/so-tay-thi-sinh", label: "pub.handbook" }, { href: "/quy-che-thi", label: "pub.rules" }, { href: "/cau-hoi-thuong-gap", label: "pub.faq" },
];

export default async function Page() {
  const [{ t, locale }, specs] = await Promise.all([getT(), publicDocs("SPEC")]);
  return (
    <>
      <PageBanner title={t("pub.title")} lead={t("pub.lead")} />
      <div className="space-y-10">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LINKS.map((l) => <Link key={l.href} href={l.href} className="card lift block"><h2 className="font-semibold text-[var(--navy)]">{t(l.label)}</h2>{l.lead && <p className="mt-1 text-sm text-slate-600">{t(l.lead)}</p>}</Link>)}
          <Link href="/dang-ky-thi" className="card lift block !bg-[var(--brand)] text-white"><h2 className="font-semibold">{t("pub.register")} →</h2></Link>
        </section>
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-[var(--navy)]">{t("pub.spec")}</h2>
          {!specs.length && <p className="card text-slate-600">{t("pub.soon")}</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {specs.map((d) => <Link key={d.slug} href={`/thong-tin-thi/${(d.framework_code ?? "").toLowerCase()}`} className="card lift block"><p className="text-sm font-bold text-[var(--brand)]">{d.framework_code}</p><h3 className="mt-1 font-semibold">{inLang(locale, d.title_vi, d.title_en)}</h3></Link>)}
          </div>
        </section>
      </div>
    </>
  );
}
