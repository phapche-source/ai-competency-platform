import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge } from "@/components/fields";
import { Md } from "@/components/learn/md";
import { PackageFrame } from "@/components/learn/package-frame";
import { StartQuiz } from "@/components/learn/start-quiz";
import { getT } from "@/i18n/server";
import { lessonDoneAction } from "@/lib/learn/actions";
import { pick, type ModuleView } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t, locale }, { data: m }] = await Promise.all([getT(), rpc<ModuleView>("app_learn_module", { p_id: id })]);
  if (!m) notFound();
  const next = m.lesson_list.find((l) => !l.done)?.id;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/hoc-tap" className="text-sm text-[var(--brand)]">← {t("ln.backHome")}</Link>
      <div>
        <h1 className="text-2xl font-bold">{pick(locale, m.title_vi, m.title_en)}</h1>
        <p className="mt-2 flex flex-wrap gap-2">{m.domains.map((d) => <Badge key={d}>{t("ln.domain", { d })}</Badge>)}{m.hours && <Badge>{t("ln.hours", { n: m.hours })}</Badge>}<Badge tone={m.progress === 100 ? "good" : "plain"}>{t("ln.progress", { n: m.progress })}</Badge></p>
      </div>
      {Boolean(m.outcomes?.length) && <section className="card"><h2 className="font-semibold">{t("ln.outcomes")}</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{m.outcomes!.map((o) => <li key={o}>{o}</li>)}</ul></section>}
      {!m.lesson_list.length && <p className="card text-sm text-slate-500">{t("ln.noLesson")}</p>}
      {m.lesson_list.map((l, i) => (
        <details key={l.id} open={l.id === next} className="card">
          <summary className="cursor-pointer font-semibold">{i + 1}. {pick(locale, l.title_vi, l.title_en)} {l.minutes && <span className="text-sm font-normal text-slate-500">· {t("ln.minutes", { n: l.minutes })}</span>} {l.done && <Badge tone="good">{t("ln.doneMark")}</Badge>}</summary>
          <div className="mt-4 space-y-4">
            <Md text={pick(locale, l.body_vi, l.body_en)} />
            {l.video_url && <a className="btn-ghost" href={l.video_url} target="_blank" rel="noopener noreferrer">{t("ln.video")} ↗</a>}
            {l.package_id && <PackageFrame lesson={l.id} />}
            <ActionForm action={lessonDoneAction} ghost={l.done} submit={t(l.done ? "ln.undone" : "ln.done")}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="on" value={l.done ? "0" : "1"} /></ActionForm>
          </div>
        </details>
      ))}
      {Boolean(m.activities?.length) && <section className="card"><h2 className="font-semibold">{t("ln.activities")}</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{m.activities!.map((o) => <li key={o}>{o}</li>)}</ul></section>}
      {m.practice > 0 && <section className="card space-y-3"><h2 className="font-semibold">{t("ln.practice")}</h2><StartQuiz purpose="PRACTICE" module={m.id} frameworks={m.frameworks} label={t("ln.practice")} /></section>}
      {(m.sources || m.licence) && <p className="text-xs text-slate-500">{[m.sources, m.licence].filter(Boolean).join(" · ")}</p>}
    </div>
  );
}
