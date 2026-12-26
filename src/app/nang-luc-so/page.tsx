import Link from "next/link";
import { getT } from "@/i18n/server";
import { contentLang, dateLocale, type MessageKey } from "@/i18n/config";
import { getSessionUser } from "@/lib/auth";
import { examCall } from "@/lib/exam/theory";
import { nlsError, publicPrograms } from "@/lib/nls/api";
import type { Home, PublicProgram } from "@/lib/nls/types";
import { DiagnosticForm, StartButton } from "./start-forms";

export async function generateMetadata() {
  return { title: `${(await getT()).t("nl.title")} · AIVAC` };
}

export default async function DigitalCompetency({ searchParams }: { searchParams: Promise<{ ct?: string }> }) {
  const [{ ct }, { t, locale }, user] = await Promise.all([searchParams, getT(), getSessionUser()]);
  let programs: PublicProgram[], home: Home | null;
  try {
    [programs, home] = await Promise.all([publicPrograms(), user ? examCall<Home>("ap_home", {}) : null]);
  } catch (e) {
    return <p className="card text-red-700">{await nlsError(e)}</p>;
  }
  const lang = contentLang(locale);
  const program = programs.find((p) => p.code === ct) ?? programs[0];
  const branchName = (code: string, b: string) => programs.find((p) => p.code === code)?.branches.find((x) => x.code === b)?.name[lang] ?? b;
  const time = (d: string) => new Date(d).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
  const kind = (k: string) => t(`nl.kind.${k}` as MessageKey);
  const diagnostic = programs.filter((p) => home?.diagnostic.some((d) => d.program === p.code));

  return (
    <div className="space-y-8">
      <header className="max-w-3xl space-y-3">
        <h1 className="text-3xl font-bold">{t("nl.title")}</h1>
        <p className="text-slate-600">{t("nl.lead")}</p>
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{t("nl.notRecognised")}</p>
      </header>

      {!home ? (
        <p className="card">{t("nl.signIn")} <Link className="font-semibold text-[var(--brand)] underline" href="/dang-nhap?next=/nang-luc-so">{t("nav.login")}</Link></p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="card space-y-3">
            <h2 className="font-semibold">{t("nl.events")}</h2>
            {!home.events.length && <p className="text-sm text-slate-500">{t("nl.noEvents")}</p>}
            <ul className="divide-y divide-slate-100">
              {home.events.map((e) => (
                <li key={e.id} className="space-y-2 py-3 text-sm">
                  <p className="font-medium">{e.name} <span className="badge ml-1">{kind(e.kind)}</span></p>
                  <p className="text-slate-600">{e.program} · {branchName(e.program, e.branch)} · {time(e.starts_at)} – {time(e.ends_at)}</p>
                  {e.kind === "CERTIFICATION" && <p className="text-xs text-slate-500">{t("nl.certNeeds")} <Link className="underline" href="/ho-so">{t("profile.nav")}</Link></p>}
                  {e.open ? <StartButton event={e.id} /> : <p className="text-amber-800">{t("nl.opensAt", { at: time(e.starts_at) })}</p>}
                </li>
              ))}
            </ul>
          </section>
          <section className="card space-y-3">
            <h2 className="font-semibold">{t("nl.diagTitle")}</h2>
            <p className="text-sm text-slate-600">{t("nl.diagLead")}</p>
            {diagnostic.length ? <DiagnosticForm programs={diagnostic.map(({ code, name, branches }) => ({ code, name, branches }))} /> : <p className="text-sm text-slate-500">{t("nl.diagNone")}</p>}
          </section>
          <section className="card space-y-3 lg:col-span-2">
            <h2 className="font-semibold">{t("nl.mine")}</h2>
            {!home.sessions.length && <p className="text-sm text-slate-500">{t("nl.noSessions")}</p>}
            <ul className="divide-y divide-slate-100 text-sm">
              {home.sessions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <span className="min-w-0 flex-1 basis-64"><b>{s.event ?? kind(s.kind)}</b><span className="block text-xs text-slate-500">{s.code} · {s.program} · {branchName(s.program, s.branch)} · {time(s.at)}</span></span>
                  <span className="badge">{t(`nl.state.${s.status}` as MessageKey)}</span>
                  <Link className="btn-ghost" href={`/nang-luc-so/${s.id}`}>{t(["MARKING", "DONE"].includes(s.status) ? "nl.seeResult" : "nl.continue")}</Link>
                </li>
              ))}
            </ul>
            {home.credentials.map((c) => (
              <p key={c.code} className="flex flex-wrap items-center gap-3 rounded-lg bg-[var(--sky)] px-4 py-3 text-sm">
                <span className="flex-1"><b>{c.level[lang]}</b> · {c.program} · <span className="font-mono">{c.code}</span></span>
                {c.status === "VALID" ? <a className="btn-ghost" href={`/nang-luc-so/chung-nhan/${c.code}`}>{t("nl.pdf")}</a> : <span className="badge">{t("nl.revoked")}</span>}
              </p>
            ))}
          </section>
          <section className="card space-y-2 text-sm lg:col-span-2">
            <h2 className="text-base font-semibold">{t("nl.vneid")}</h2>
            <p className="text-slate-600">{t(home.vneid.mode === "MOCK" ? "nl.vneidMock" : "nl.vneidOff")}</p>
            {home.vneid.link && <p className="text-amber-800">{t(home.vneid.link.mode === "LIVE" ? "nl.vneidLive" : "nl.vneidMockDone", { at: time(home.vneid.link.at) })}</p>}
            {home.vneid.mode === "MOCK" && !home.vneid.link && <Link className="btn-ghost" href="/nang-luc-so/vneid">{t("nl.vneidTry")}</Link>}
          </section>
        </div>
      )}

      <nav className="flex flex-wrap gap-2 border-b border-slate-200" aria-label={t("nl.frameworks")}>
        {programs.map((p) => (
          <Link key={p.code} href={`/nang-luc-so?ct=${p.code}#khung`} aria-current={p === program ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-3 text-sm font-semibold ${p === program ? "border-[var(--brand)] text-[var(--brand)]" : "border-transparent text-slate-600 hover:text-slate-900"}`}>{p.name[lang]}</Link>
        ))}
      </nav>
      {program && <Framework program={program} />}
    </div>
  );
}

async function Framework({ program }: { program: PublicProgram }) {
  const { t, locale } = await getT();
  const lang = contentLang(locale);
  const strands = [...new Map(program.topics.map((x) => [x.strand, lang === "vi" ? x.strand_vi : x.strand_en ?? x.strand_vi])).entries()];
  const num = (n: number) => n.toLocaleString(dateLocale(locale));
  const source = (text: string | null | undefined, url: string | null | undefined) =>
    text ? (url ? <a className="text-[var(--brand)] underline" href={url} target="_blank" rel="noopener noreferrer">{text}</a> : text) : t("nl.noSource");
  return (
    <section id="khung" className="scroll-mt-24 space-y-5">
      <div className="space-y-1 text-sm text-slate-600">
        <p><b className="text-slate-900">{program.framework?.name}</b></p>
        <p>{program.framework?.reference}. {t("nl.effective", { d: program.framework?.effective ? new Date(program.framework.effective).toLocaleDateString(dateLocale(locale), { timeZone: "UTC" }) : "—" })}</p>
        {lang === "en" && <p className="text-amber-800">{t("nl.workingTranslation")}</p>}
        {!program.descriptors && <p className="text-amber-800">{t("nl.noDescriptors")}</p>}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {strands.map(([code, name]) => (
          <div key={code} className="card">
            <h3 className="font-semibold text-[var(--navy)]">{code.replace(/^QL\./, "")}. {name}</h3>
            {code.startsWith("QL.") && <p className="mt-1 text-xs text-amber-800">{t("nl.managerOnly")}</p>}
            <ul className="mt-2 space-y-1.5 text-sm">
              {program.topics.filter((x) => x.strand === code).map((x) => (
                <li key={x.code} className="flex gap-2"><span className="w-20 shrink-0 font-mono text-xs leading-5 text-slate-500">{program.prefix}{x.code}</span><span>{lang === "vi" ? x.vi : x.en ?? x.vi}</span></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <h3 className="mb-2 font-semibold">{t("nl.routing")}</h3>
        <table className="tbl">
          <thead><tr><th>{t("nl.audience")}</th><th>{t("nl.expected")}</th><th>{t("nl.source")}</th></tr></thead>
          <tbody>
            {program.branches.map((b) => {
              const l = program.levels.find((x) => x.code === b.level);
              return <tr key={b.code}><td className="font-medium">{b.name[lang]}</td><td>{l ? `${l.band ? `${l.band[lang]} · ` : ""}${l.name[lang]}` : t("nl.noLevel")}</td><td>{source(b.source, b.url)}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
      <div className="card space-y-2 text-sm">
        <h3 className="text-base font-semibold">{t("nl.scoringTitle")}</h3>
        <ul className="list-disc space-y-1 pl-5 text-slate-600">
          <li>{t("nl.scoring1", { e: num(program.scoring.weights.EASY), m: num(program.scoring.weights.MEDIUM), h: num(program.scoring.weights.HARD) })}</li>
          <li>{t("nl.scoring2", { a: program.scoring.theory_max, b: program.scoring.practical_max, c: program.scoring.theory_max + program.scoring.practical_max })}</li>
          <li>{t("nl.scoring3", { n: program.scoring.level_pass })}</li>
          <li>{t("nl.scoring4", { list: program.scoring.gates.map((g) => {
            const x = program.topics.find((k) => k.code === g.code) ?? program.topics.find((k) => k.strand === g.code);
            const name = x ? (x.code === g.code ? (lang === "vi" ? x.vi : x.en ?? x.vi) : (lang === "vi" ? x.strand_vi : x.strand_en ?? x.strand_vi)) : g.code;
            return `${name} ≥ ${g.min}/100`;
          }).join("; ") })}</li>
        </ul>
        {program.scoring.provisional && <p className="text-amber-800">{t("nl.provisional")}</p>}
      </div>
    </section>
  );
}
