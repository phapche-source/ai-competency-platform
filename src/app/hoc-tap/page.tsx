import Link from "next/link";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge, vnDate } from "@/components/fields";
import { ModuleLink } from "@/components/learn/module-link";
import { StartQuiz } from "@/components/learn/start-quiz";
import { getT } from "@/i18n/server";
import { enrolAction } from "@/lib/learn/actions";
import { band, pick, type Home } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";

export default async function Page() {
  const [{ t, locale }, { data, error }] = await Promise.all([getT(), rpc<Home>("app_learn_home")]);
  if (!data) return <p className="card text-red-700">{error}</p>;
  const d = data.diagnostic;
  const suggested = data.modules.filter((m) => d?.suggested.includes(m.id)).sort((a, b) => d!.suggested.indexOf(a.id) - d!.suggested.indexOf(b.id));
  const paths = [...data.paths].sort((a, b) => Number(Boolean(b.enrolled)) - Number(Boolean(a.enrolled)));
  return (
    <div className="space-y-8">
      <div><h1 className="text-2xl font-bold">{t("ln.title")}</h1><p className="mt-1 text-slate-600">{t("ln.lead")}</p><p className="mt-1 text-sm text-slate-500">{t("ln.notExam")}</p></div>
      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t("ln.diag")}</h2>
        <p className="text-sm text-slate-600">{t("ln.diagLead")}</p>
        {d && <>
          <p className="text-sm"><Link className="font-medium text-[var(--brand)] hover:underline" href={`/hoc-tap/bai/${d.id}`}>{t("ln.diagLast", { c: d.correct, n: d.total, f: d.framework_code, d: vnDate(d.finished_at) })}</Link></p>
          <p className="flex flex-wrap gap-2">{Object.entries(d.by_domain).sort().map(([k, s]) => { const b = band(s); return <Badge key={k} tone={b === "High" ? "good" : b === "Mid" ? "plain" : "warn"}>{k}: {t(`ln.band${b}`)}</Badge>; })}</p>
        </>}
        {data.can_diagnose ? <StartQuiz purpose="DIAGNOSTIC" initial={d?.framework_code} label={t(d ? "ln.diagAgain" : "ln.diagStart")} /> : <p className="text-sm text-amber-800">{t("ln.diagNone")}</p>}
      </section>
      {suggested.length > 0 && <section><h2 className="mb-3 text-lg font-semibold">{t("ln.suggested")}</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{suggested.map((m) => <ModuleLink key={m.id} m={m} />)}</div></section>}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">{t("ln.paths")}</h2>
        {!paths.length && <p className="text-sm text-slate-500">{t("ln.pathNone")}</p>}
        {paths.map((p) => (
          <details key={p.id} open={Boolean(p.enrolled)} className="card">
            <summary className="cursor-pointer"><b>{pick(locale, p.name_vi, p.name_en)}</b> <Badge>{p.framework_code}{p.level_code ? ` · ${p.level_code}` : ""}</Badge> {p.enrolled && <Badge tone="good">{t("ln.progress", { n: Math.round(p.modules.reduce((n, m) => n + m.progress, 0) / Math.max(p.modules.length, 1)) })}</Badge>}</summary>
            <p className="mt-2 text-sm text-slate-600">{pick(locale, p.description_vi, p.description_en)}</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{p.modules.map((m) => <ModuleLink key={m.id} m={m} />)}</div>
            {p.enrolled === "COHORT" ? <p className="mt-3 text-sm text-slate-500">{t("ln.byClass")}</p> : (
              <ActionForm action={enrolAction} ghost={Boolean(p.enrolled)} submit={t(p.enrolled ? "ln.leave" : "ln.enrol")} className="mt-3"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="on" value={p.enrolled ? "0" : "1"} /></ActionForm>
            )}
          </details>
        ))}
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("ln.modules")}</h2>
        {!data.modules.length && <p className="text-sm text-slate-500">{t("ln.modNone")}</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.modules.map((m) => <ModuleLink key={m.id} m={m} />)}</div>
      </section>
      {data.modules.some((m) => m.practice > 0) && <section className="card space-y-3"><h2 className="font-semibold">{t("ln.practiceAll")}</h2><StartQuiz purpose="PRACTICE" label={t("ln.practice")} /></section>}
    </div>
  );
}
