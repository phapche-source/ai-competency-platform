"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Badge } from "@/components/fields";
import { useT } from "@/i18n/client";
import { answerAction, finishAction } from "@/lib/learn/actions";
import { band, pick, type Quiz } from "@/lib/learn/types";

export function QuizPlayer({ initial }: { initial: Quiz }) {
  const { t, locale } = useT();
  const [quiz, setQuiz] = useState(initial);
  const [at, setAt] = useState(() => Math.max(initial.items.findIndex((i) => !i.answer), 0));
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (call: () => Promise<{ data: Quiz | null; error: string | null }>) => start(async () => {
    const r = await call().catch(() => ({ data: null, error: t("common.error") }));
    setErr(r.error);
    if (r.data) setQuiz(r.data);
  });
  const left = quiz.items.filter((i) => !i.answer).length;
  const shown = quiz.finished ? quiz.items : [quiz.items[at]];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {quiz.finished && (
        <section className="card space-y-3">
          <h1 className="text-2xl font-bold">{t("ln.result", { c: quiz.correct ?? 0, n: quiz.total })}</h1>
          {quiz.purpose === "DIAGNOSTIC" && <p className="text-sm text-slate-600">{t("ln.diagLead")}</p>}
          <p className="flex flex-wrap gap-2">{Object.entries(quiz.by_domain ?? {}).sort().map(([d, s]) => { const b = band(s); return <Badge key={d} tone={b === "High" ? "good" : b === "Mid" ? "plain" : "warn"}>{d}: {s.correct}/{s.total} · {t(`ln.band${b}`)}</Badge>; })}</p>
          <Link className="btn inline-block" href="/hoc-tap">{t("ln.backHome")}</Link>
        </section>
      )}
      {shown.map((q) => {
        const known = q.key !== undefined;
        return (
          <section key={q.id} className="card space-y-4">
            <p className="flex items-center gap-2 text-sm text-slate-500">{t("ln.q", { i: quiz.items.indexOf(q) + 1, n: quiz.total })}<Badge>{q.domain}</Badge></p>
            <h2 className="text-lg font-semibold">{pick(locale, q.stem_vi, q.stem_en)}</h2>
            <div className="space-y-2" role="radiogroup" aria-label={pick(locale, q.stem_vi, q.stem_en)}>
              {q.options.map((o) => (
                <button key={o.key} type="button" role="radio" aria-checked={q.answer === o.key} disabled={pending || known} onClick={() => run(() => answerAction(quiz.id, q.id, o.key))}
                  className={`flex w-full gap-3 rounded-lg border px-4 py-3 text-left text-sm transition ${known && o.key === q.key ? "border-emerald-500 bg-emerald-50" : known && o.key === q.answer ? "border-red-400 bg-red-50" : q.answer === o.key ? "border-[var(--blue)] bg-[var(--sky)]" : "border-slate-200 hover:border-slate-400"}`}>
                  <b>{o.key}</b><span>{pick(locale, o.vi, o.en)}</span>
                </button>
              ))}
            </div>
            {known && <div role="status" className="rounded-lg bg-slate-50 p-4 text-sm"><p className={`font-semibold ${q.answer === q.key ? "text-emerald-700" : "text-red-700"}`}>{q.answer === q.key ? t("ln.right") : t("ln.wrong", { k: q.key! })}</p><p className="mt-1"><b>{t("ln.why")}:</b> {pick(locale, q.explain_vi, q.explain_en)}</p></div>}
          </section>
        );
      })}
      {err && <p className="card text-sm text-red-700">{err}</p>}
      {!quiz.finished && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-ghost disabled:opacity-40" disabled={!at} onClick={() => setAt(at - 1)}>{t("ln.prev")}</button>
          {at < quiz.items.length - 1 && <button type="button" className="btn" onClick={() => setAt(at + 1)}>{t("ln.next")}</button>}
          {(at === quiz.items.length - 1 || !left) && <button type="button" className="btn" disabled={pending} onClick={() => { if (!left || window.confirm(t("ln.finishAsk", { n: left }))) run(() => finishAction(quiz.id)); }}>{t("ln.finish")}</button>}
        </div>
      )}
    </div>
  );
}
