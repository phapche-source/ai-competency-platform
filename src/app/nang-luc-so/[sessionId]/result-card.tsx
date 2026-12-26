import Link from "next/link";
import { contentLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { PublicProgram, ResultView } from "@/lib/nls/types";

export async function ResultCard({ view, program }: { view: ResultView; program: PublicProgram }) {
  const { t, locale } = await getT();
  const lang = contentLang(locale);
  const r = view.result;
  const branch = (c: string | null) => program.branches.find((b) => b.code === c)?.name[lang] ?? c;
  const topic = (code: string) => {
    const x = program.topics.find((k) => k.code === code);
    if (x) return `${program.prefix}${code} ${lang === "vi" ? x.vi : x.en ?? x.vi}`;
    const s = program.topics.find((k) => k.strand === code);
    return s ? (lang === "vi" ? s.strand_vi : s.strand_en ?? s.strand_vi) : code;
  };
  const level = (code: string | null) => {
    const l = program.levels.find((x) => x.code === code);
    return l ? `${l.band ? `${l.band[lang]} · ` : ""}${l.name[lang]}` : t("nl.notReached");
  };
  const head = (
    <div>
      <h1 className="text-2xl font-bold">{t(`nl.kind.${view.kind}` as MessageKey)}</h1>
      <p className="mt-1 text-sm text-slate-600">{view.code} · {program.name[lang]} · {branch(view.branch)}{view.base ? ` (${branch(view.base)})` : ""}</p>
    </div>
  );
  if (!view.ready || !r)
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        {head}
        <p className="card">{t(view.state === "MARKING" ? "nl.waitMarks" : "nl.waitSign")}</p>
        <Link className="btn-ghost" href="/nang-luc-so">{t("nl.back")}</Link>
      </div>
    );
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {head}
      <section className="card space-y-4">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-3">
          <div><p className="text-sm text-slate-500">{t("nl.finalLevel")}</p><p className="text-2xl font-bold text-[var(--navy)]">{level(r.level)}</p></div>
          <Score label={t("nl.theory")} value={r.theory} max={r.theory_max} />
          {r.practical != null && r.practical_max != null && <Score label={t("nl.practical")} value={r.practical} max={r.practical_max} />}
          {r.total != null && r.practical_max != null && <Score label={t("nl.total")} value={r.total} max={r.theory_max + r.practical_max} />}
        </div>
        {r.practical_level !== null || r.practical_levels ? <p className="text-sm text-slate-600">{t("nl.lowerOf", { a: level(r.theory_level), b: level(r.practical_level) })}</p> : null}
        <p className="text-sm text-slate-600">{t(`nl.value.${view.kind}` as MessageKey)}</p>
        {r.provisional && <p className="text-sm text-amber-800">{t("nl.provisional")}</p>}
        {view.credential && <a className="btn" href={`/nang-luc-so/chung-nhan/${view.credential}`}>{t("nl.pdf")}</a>}
      </section>
      <section className="card space-y-3">
        <h2 className="font-semibold">{t("nl.byDomain")}</h2>
        {Object.entries(r.domains).sort(([a], [b]) => a.localeCompare(b)).map(([code, pct]) => (
          <div key={code} className="text-sm">
            <div className="flex justify-between gap-4"><span>{topic(code)}</span><b className="tabular-nums">{Math.round(pct)}%</b></div>
            <div className="mt-1 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-[var(--brand)]" style={{ width: `${pct}%` }} /></div>
          </div>
        ))}
      </section>
      {r.gates.length > 0 && (
        <section className="card space-y-2 text-sm">
          <h2 className="text-base font-semibold">{t("nl.gates")}</h2>
          <p className="text-slate-600">{t("nl.gatesLead")}</p>
          <ul className="space-y-1">{r.gates.map((g) => (
            <li key={g.code} className={g.pass ? "text-emerald-800" : "text-red-700"}>{g.pass ? "✓" : "✗"} {topic(g.code)}: {g.percent == null ? t("nl.notMeasured") : `${Math.round(g.percent)}/100`} ({t("nl.need", { n: g.min })})</li>
          ))}</ul>
        </section>
      )}
      {!!view.learn?.length && (
        <section className="card space-y-3 text-sm">
          <h2 className="text-base font-semibold">{t("nl.learn")}</h2>
          <p className="text-slate-600">{t("nl.learnLead")}</p>
          <ol className="space-y-3">{view.learn.map((x) => (
            <li key={x.topic}><b>{topic(x.topic)}</b> <span className="text-slate-500">({Math.round(x.percent)}%)</span>
              {x.modules.length ? <ul className="list-disc pl-5">{x.modules.map((m) => <li key={m.code}>{m.title[lang]}{m.hours ? ` · ${t("nl.hours", { n: m.hours })}` : ""}</li>)}</ul> : <p className="text-slate-500">{t("nl.noModules")}</p>}</li>
          ))}</ol>
        </section>
      )}
      <Link className="btn-ghost" href="/nang-luc-so">{t("nl.back")}</Link>
    </div>
  );
}

function Score({ label, value, max }: { label: string; value: number; max: number }) {
  return <div><p className="text-sm text-slate-500">{label}</p><p className="text-xl font-semibold tabular-nums">{value}<span className="text-sm font-normal text-slate-500">/{max}</span></p></div>;
}
