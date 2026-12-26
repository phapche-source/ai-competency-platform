import Link from "next/link";
import { notFound } from "next/navigation";
import { DomainProfile, type DomainRow } from "@/components/domain-profile";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { RULE_VIEW } from "@/lib/ops/levels";
import { vnTime } from "@/lib/ops/dates";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { ops } from "../../ops";
import { TwoStep } from "../../two-step";
import { Reasons, type Reason } from "../../reasons";

type Trace = {
  session: { id: string; code: string; name: string; population: string; level: string; test_only: boolean; submitted_at: string };
  theory: { raw: number; max: number; scaled: number; max_level: string | null } | null;
  final: { state: string; percent: number | null; pass_threshold_pct: number | null; critical_failure: boolean; proposed_level: string | null };
  fingerprint: string; profile: DomainRow[];
  v12: { mode: "ADVISORY" | "REQUIRED"; status: "PENDING" | "MET" | "NOT_MET" | "INSUFFICIENT_EVIDENCE"; output: { awarded_level: string | null; blocked_level: string | null; reasons: Reason[] }; provisional: boolean; snapshot_at: string | null };
  tasks: { seq: number; code: string; title: string; submitted_at: string | null; result: { rubric_percent: number | null } | null; manifest: { sha256: string } | null; defense: string | null; passes: { assignment_id: string; pass: number; status: string; rater: string; rubric: string; levels: Record<string, string> | null; critical: boolean | null; percent: number | null; at: string | null }[] }[];
  signatures: { name: string; at: string }[]; credential: { status: string; credential_code: string | null } | null;
  replay: { same_level: boolean; marks_unchanged: boolean; decided_level: string | null; replayed_level: string | null; decided_percent: number | null; percent_now: number | null; v12_same: boolean | null; params_changed: boolean | null } | null;
  critical: { choices: { id: string; code: string; title: string; version: number }[]; findings: { id: string; seq: number | null; title: string; code: string; version: number; appeal: string; evidence: string; status: "PROPOSED" | "CONFIRMED" | "REJECTED" | "WITHDRAWN"; mine: boolean; by: string; at: string; decided_by: string | null; decided_at: string | null }[] };
  incidents: { type: string; status: string; at: string }[]; appeals: { status: string; outcome: string | null; at: string }[];
  log: { action: string; reason: string | null; by: string | null; at: string }[];
};

export default async function DecisionTrace({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(RULE_VIEW);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_decision_trace", { p_session_id: id });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  if (!data) notFound();
  const x = data as Trace, f = x.final, r = x.replay, v = x.v12;
  const mayFind = hasAnyRole(user, ["EXAM_BOARD", "CHIEF_RATER", "MODERATOR"]);
  const facts: [string, React.ReactNode][] = [
    [t("lv.session"), `${x.session.code}${x.session.test_only ? " · test" : ""}`], [t("lv.level"), `${x.session.population} · ${x.session.level}`], [t("lv.submitted"), vnTime(locale, x.session.submitted_at)],
    [t("lv.theoryM"), x.theory ? `${x.theory.scaled}/130 (${x.theory.max_level ?? "—"})` : "—"], [t("lv.score"), f.percent != null ? `${f.percent}%` : "—"], [t("lv.threshold"), `> ${f.pass_threshold_pct}%`],
    [t("lv.proposed"), f.state !== "FINAL" ? t("lv.waiting") : (f.proposed_level ?? t("lv.notReached"))],
    [t("lv.signatures"), x.signatures.length ? x.signatures.map((s) => `${s.name} (${vnTime(locale, s.at)})`).join("; ") : "—"],
    [t("lv.credential"), x.credential?.credential_code ?? t(x.credential?.status === "BLOCKED_BY_RELEASE_GATE" ? "lv.credBlocked" : "lv.credNone")],
  ];
  return (
    <div className="space-y-5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><Link href="/quan-tri/ket-luan" className="text-[var(--brand)] underline">{t("wk.back")}</Link><h1 className="text-2xl font-bold">{t("lv.trace")}: {x.session.name}</h1><p className="mt-1 text-slate-600">{t("lv.traceLead")}</p></div>
        <a className="btn-ghost" href={`/quan-tri/ket-luan/${id}/json`}>{t("lv.json")}</a>
      </div>
      <dl className="card grid gap-x-6 gap-y-2 sm:grid-cols-[180px_1fr]">
        {facts.map(([k, val]) => <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd>{val}</dd></div>)}
      </dl>
      <section className="card"><DomainProfile rows={x.profile} /></section>

      <section className="card space-y-2">
        <h2 className="text-base font-semibold">{t("lv.v12")}</h2>
        <p><span className="badge">{t(`lv.v12s.${v.status}`)}</span> {t(`lv.mode.${v.mode}`)}</p>
        <p>{t("lv.v12Award", { l: v.output.awarded_level ?? t("lv.none") })}</p>
        {v.output.blocked_level && <><p>{t("lv.v12Block", { l: v.output.blocked_level })}</p><Reasons rows={v.output.reasons} /></>}
        {v.provisional && <p className="text-xs text-amber-700">{t("lv.provisional")}</p>}
        {v.snapshot_at && <p className="text-xs text-slate-500">{t("lv.snapshot", { at: vnTime(locale, v.snapshot_at) })}</p>}
      </section>

      {r && (
        <section className="card space-y-1">
          <h2 className="text-base font-semibold">{t("lv.replay")}</h2>
          <p className={r.same_level ? "text-emerald-700" : "text-red-700"}>{r.same_level ? t("lv.replayOk") : t("lv.replayBad", { a: r.decided_level ?? t("lv.notReached"), b: r.replayed_level ?? t("lv.notReached") })}</p>
          <p className={r.marks_unchanged ? "" : "text-red-700"}>{r.marks_unchanged ? t("lv.marksSame") : t("lv.marksDiff", { a: r.decided_percent ?? "—", b: r.percent_now ?? "—" })}</p>
          {r.v12_same === false && <p className="text-red-700">{t("lv.v12Diff")}</p>}
          {r.params_changed && <p className="text-slate-600">{t("lv.paramsDiff")}</p>}
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("lv.marking")}</h2>
        {x.tasks.map((k) => (
          <article key={k.seq} className="space-y-1 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
            <p><b>{t("lv.task")} {k.seq}</b> · {k.code} · {k.title} · {k.result?.rubric_percent ?? "—"}%{k.defense && ` · ${t("lv.defense")}: ${t(`pr.c.${k.defense}` as MessageKey)}`}</p>
            {k.passes.map((p) => <p key={p.assignment_id} className="text-slate-600">{t("lv.pass", { n: p.pass })}: {p.rater} · {p.rubric} · {p.percent ?? "—"}%{p.levels ? ` · ${Object.entries(p.levels).map(([c, l]) => `${c}=${l}`).join(", ")}` : ""}{p.critical ? ` · ${t("lv.critical")}` : ""}{p.at ? ` · ${vnTime(locale, p.at)}` : ""}</p>)}
            {k.manifest && <p className="break-all font-mono text-xs text-slate-400">{t("lv.receipt")}: {k.manifest.sha256}</p>}
          </article>
        ))}
      </section>

      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("lv.findings")}</h2>
        {f.critical_failure && !x.critical.findings.some((y) => y.status === "CONFIRMED") && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">{t("lv.findingNeed")}</p>}
        {x.critical.findings.map((y) => (
          <article key={y.id} className="space-y-1 border-t border-slate-100 pt-3">
            <p><span className="badge">{t(`lv.status.${y.status}`)}</span> <b>{y.code}</b> {y.title} · {y.seq ? `${t("lv.task")} ${y.seq}` : t("lv.wholeExam")}</p>
            <p className="whitespace-pre-line">{y.evidence}</p>
            <p className="text-xs text-slate-500">{t("wk.by", { name: y.by, at: vnTime(locale, y.at) })}{y.decided_by && ` · ${t("wk.by", { name: y.decided_by, at: vnTime(locale, y.decided_at) })}`} · {t("lv.cAppeal")}: {y.appeal}</p>
            {y.status === "PROPOSED" && (y.mine || mayFind) && <TwoStep id={y.id} mine={y.mine} action={ops.bind(null, "findingDecide")} />}
          </article>
        ))}
        {mayFind && (x.critical.choices.length ? (
          <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("lv.findingAdd")}</summary>
            <ActionForm action={ops.bind(null, "finding")} submit={t("lv.findingAdd")} className="mt-2 space-y-3">
              <input type="hidden" name="session" value={id} />
              <label className="block">{t("lv.cTitle")}<select name="failure" required className="input mt-1">{x.critical.choices.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}</select></label>
              <label className="block">{t("lv.task")}<select name="seq" className="input mt-1"><option value="">{t("lv.wholeExam")}</option>{x.tasks.map((k) => <option key={k.seq} value={k.seq}>{k.seq} · {k.code}</option>)}</select></label>
              <label className="block">{t("lv.evidence10")}<textarea name="evidence" required minLength={10} maxLength={4000} className="input mt-1 min-h-20" /></label>
            </ActionForm>
          </details>
        ) : <p className="text-slate-500">{t("lv.findingNone")}</p>)}
      </section>

      {(x.incidents.length > 0 || x.appeals.length > 0) && (
        <section className="card space-y-1">
          {x.incidents.map((i) => <p key={i.at}>{t("lv.incidents")}: {i.type} · {t(`cx.ap.ist.${i.status}` as MessageKey)} · {vnTime(locale, i.at)}</p>)}
          {x.appeals.map((a) => <p key={a.at}>{t("lv.appeals")}: {t(`cx.ap.st.${a.status}` as MessageKey)}{a.outcome ? ` · ${t(`cx.ap.out.${a.outcome}` as MessageKey)}` : ""} · {vnTime(locale, a.at)}</p>)}
        </section>
      )}
      <details className="card"><summary className="cursor-pointer font-semibold">{t("lv.log", { n: x.log.length })}</summary>
        <ul className="mt-2 space-y-1">{x.log.map((l, i) => <li key={i}>{vnTime(locale, l.at)} · <span className="font-mono text-xs">{l.action}</span> · {l.by ?? "—"}{l.reason ? ` · ${l.reason}` : ""}</li>)}</ul>
      </details>
    </div>
  );
}
