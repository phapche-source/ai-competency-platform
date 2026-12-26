import Link from "next/link";
import type { MessageKey } from "@/i18n/config";
import { PageBanner } from "@/components/page-banner";
import { getSessionUser } from "@/lib/auth";
import { nacatText, readNacat } from "@/lib/nacat/server";
import type { Outcome, Portal } from "@/lib/nacat/types";
import { Section, Tag, toneOf } from "./ui";

type Verified = { org: string; round: string; version: string; outcome: Outcome; period_from: string; period_to: string; signed_at: string; appeal_open: boolean };

/** Public NACAT page: what is assessed, what must be true before results are recognised, result lookup. */
export default async function Page({ searchParams }: { searchParams: Promise<{ ma?: string }> }) {
  const ma = (await searchParams).ma?.trim().slice(0, 40);
  const [x, user, portal, found] = await Promise.all([nacatText(), getSessionUser(), readNacat<Portal>("portal"), ma ? readNacat<Verified>("verify", { p_code: ma }) : null]);
  const { t, two, name, day } = x;
  const status = portal?.version?.status ?? "DRAFT";
  return (
    <div className="space-y-8">
      <PageBanner label="NACAT" title={t("nacat.portalTitle")} lead={t("nacat.portalLead")} />
      <div className="card flex flex-wrap items-center justify-between gap-4">
        <p className="min-w-0 flex-1 text-sm"><Tag tone={portal?.activated ? "good" : "warn"}>{t(portal?.activated ? "nacat.officialBadge" : status === "DRAFT" ? "nacat.draftBadge" : "nacat.pilotBadge")}</Tag>{" "}
          {t(portal?.activated ? "nacat.portalActive" : status === "DRAFT" ? "nacat.portalDraft" : "nacat.portalPilot")}</p>
        <div className="flex flex-wrap gap-2"><Link className="btn" href="/nacat/dang-ky">{t("nacat.start")}</Link>{user && <Link className="btn-ghost" href="/nacat/lam-viec">{t("nacat.workspace")}</Link>}</div>
      </div>
      <section className="grid gap-4 md:grid-cols-2">
        <div className="card"><h2 className="font-semibold text-[var(--navy)]">{t("nacat.iTitle")}</h2><p className="mt-2 text-sm text-slate-600">{t("nacat.iText")}</p><Link href="/khung" className="mt-3 inline-block text-sm text-[var(--blue)] underline">{t("nacat.iLink")}</Link></div>
        <div className="card"><h2 className="font-semibold text-[var(--navy)]">{t("nacat.oTitle")}</h2><p className="mt-2 text-sm text-slate-600">{t("nacat.oText")}</p></div>
      </section>
      <Section title={t("nacat.condTitle")} lead={t("nacat.condLead")}>
        <ul className="grid gap-2 sm:grid-cols-2">{portal?.conditions.map((c) => (
          <li key={c.code} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm"><span>{two(c.title_vi, c.title_en)}</span><span className="shrink-0"><Tag tone={c.met ? "good" : "plain"}>{t(c.met ? "nacat.met" : "nacat.notMet")}</Tag></span></li>
        ))}</ul>
      </Section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[var(--navy)]">{t("nacat.domainsTitle")}</h2>
        <div className="grid gap-4 md:grid-cols-2">{portal?.domains.map((d) => (
          <div key={d.code} className="card"><h3 className="font-semibold">{d.code} · {name(d.name)}</h3><p className="mt-1 text-sm text-slate-600">{two(d.observe_vi, d.observe_en)}</p>
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">{d.indicators.map((i) => <li key={i.code}>{two(i.title_vi, i.title_en)}</li>)}</ol></div>
        ))}</div>
      </section>
      <Section title={t("nacat.verifyTitle")}>
        <form className="flex flex-wrap items-end gap-3 text-sm"><label className="grow">{t("nacat.verifyCode")}<input name="ma" defaultValue={ma} required className="input mt-1" /></label><button className="btn">{t("nacat.verifyBtn")}</button></form>
        {ma && (found ? <div className="rounded-lg bg-[var(--sky)] p-4 text-sm"><p className="font-semibold">{found.org}</p><p><Tag tone={toneOf(found.outcome)}>{t(`nacat.outcome.${found.outcome}` as MessageKey)}</Tag> · {found.version} · {day(found.period_from)} – {day(found.period_to)}</p>{found.appeal_open && <p className="mt-1 text-amber-800">{t("nacat.appealOpen")}</p>}</div>
          : <p className="text-sm text-slate-600">{t("nacat.verifyNone")}</p>)}
      </Section>
    </div>
  );
}
