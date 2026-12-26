import Link from "next/link";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { COMPONENTS, FAMILIES, GOLDEN_RULES, RULE_VIEW } from "@/lib/ops/levels";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import { ops } from "../ops";

type LevelRule = { level: string; threshold: number; components: string[]; families: string[]; floors: { domain: string; min: string | null; hard: boolean }[] };
type Case = { id: string; code: string; rule: (typeof GOLDEN_RULES)[number]; title: string; input: unknown; expected: unknown; status: "DRAFT" | "APPROVED"; mine: boolean; by: string | null };
type Run = { passed: number; failed: number; by: string; results: { id: string; ok: boolean; got: unknown }[]; replay: { total: number; same: number; different: { session_id: string; code: string }[] } };
type Page = { mode: "ADVISORY" | "REQUIRED"; min_questions: number; params: { provisional: boolean; levels: LevelRule[] }; cases: Case[]; runs: Run[]; rubrics: { id: string; code: string; title: string; tasks: string[]; families: string[]; components: string[] }[] };

export default async function LevelRules() {
  const user = await requireRole(RULE_VIEW);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_rule_page");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { mode, min_questions, params, cases, runs, rubrics } = data as Page;
  const board = hasAnyRole(user, ["EXAM_BOARD"]), expert = hasAnyRole(user, ["EXAM_BOARD", "PSYCHOMETRIC_LEAD"]), tag = expert || hasAnyRole(user, ["CHIEF_RATER"]);
  const last = runs[0], ev = (x: string) => t(`lv.ev.${x}` as MessageKey);
  const caseForm = (c?: Case) => (
    <ActionForm action={ops.bind(null, "goldenSave")} submit={t("wk.save")} className="mt-2 space-y-3">
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">{t("lv.caseCode")}<input name="code" required readOnly={!!c} defaultValue={c?.code} pattern="[A-Za-z0-9\-]{3,30}" className="input mt-1" /></label>
        <label className="block">{t("lv.caseRule")}<select name="rule" defaultValue={c?.rule} className="input mt-1">{GOLDEN_RULES.map((r) => <option key={r} value={r}>{t(`lv.rules.${r}`)}</option>)}</select></label>
      </div>
      <label className="block">{t("lv.caseTitle")}<input name="title" required minLength={5} maxLength={300} defaultValue={c?.title} className="input mt-1" /></label>
      <label className="block">{t("lv.input")}<textarea name="input" required defaultValue={JSON.stringify(c?.input ?? { m: 75 }, null, 1)} className="input mt-1 min-h-24 font-mono text-xs" /></label>
      <label className="block">{t("lv.expected")}<textarea name="expected" required defaultValue={JSON.stringify(c?.expected ?? { level: "L3" })} className="input mt-1 font-mono text-xs" /></label>
    </ActionForm>
  );
  return (
    <div className="space-y-5 text-sm">
      <div><h1 className="text-2xl font-bold">{t("lv.nav.rule")}</h1><p className="mt-1 text-slate-600">{t("lv.ruleLead")}</p></div>
      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("lv.ruleMode")}: {t(`lv.mode.${mode}`)}</h2>
        {board && (
          <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("lv.edit")}</summary>
            <ActionForm action={ops.bind(null, "ruleMode")} submit={t("wk.save")} className="mt-2 space-y-3">
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">{t("lv.ruleWarn")}</p>
              <select name="mode" defaultValue={mode} aria-label={t("lv.ruleMode")} className="input"><option value="ADVISORY">{t("lv.mode.ADVISORY")}</option><option value="REQUIRED">{t("lv.mode.REQUIRED")}</option></select>
              <label className="block">{t("lv.minQ")}<input name="min" type="number" min={1} max={50} required defaultValue={min_questions} className="input mt-1 max-w-32" /></label>
              <label className="block">{t("lv.reason")}<textarea name="reason" required minLength={10} maxLength={1000} className="input mt-1" /></label>
            </ActionForm>
          </details>
        )}
        <h3 className="font-semibold">{t("lv.params")}</h3>
        {params.provisional && <p className="text-xs text-amber-700">{t("lv.provisional")}</p>}
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>{t("lv.level")}</th><th>{t("lv.threshold")}</th><th>{t("lv.components")}</th><th>{t("lv.families")}</th><th>{t("lv.floors")}</th></tr></thead>
          <tbody>{params.levels.map((l) => <tr key={l.level}><td>{l.level}</td><td>≥ {Math.round(l.threshold * 100)}%</td><td>{l.components.map(ev).join(", ")}</td><td>{l.families.map(ev).join(", ")}</td><td>{l.floors.map((f) => `${f.domain}${f.min ? ` ≥ ${f.min}` : ""}`).join(", ")}</td></tr>)}</tbody>
        </table></div>
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-base font-semibold">{t("lv.golden")}</h2><p className="text-slate-600">{t("lv.goldenLead")}</p></div>
          <ActionForm action={ops.bind(null, "goldenRun")} submit={t("lv.runAll")}>{null}</ActionForm>
        </div>
        {last && <div className={`rounded-lg px-3 py-2 ${last.failed || last.replay.different.length ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>
          <p>{t("lv.lastRun", { ok: last.passed, bad: last.failed, who: last.by })}</p>
          <p>{t("lv.replayAll", { n: last.replay.total, same: last.replay.same, diff: last.replay.different.length })} {last.replay.different.map((d) => <Link key={d.session_id} className="mr-2 underline" href={`/quan-tri/ket-luan/${d.session_id}`}>{d.code}</Link>)}</p>
        </div>}
        {cases.map((c) => {
          const res = last?.results.find((x) => x.id === c.id);
          return (
            <details key={c.id} className="border-t border-slate-100 pt-2">
              <summary className="cursor-pointer">{res && <span className={`badge ${res.ok ? "!bg-emerald-100 !text-emerald-800" : "!bg-red-100 !text-red-800"}`}>{t(res.ok ? "lv.right" : "lv.wrong")}</span>} <b>{c.code}</b> {c.title} <span className="text-xs text-slate-500">· {t(`lv.rules.${c.rule}`)} · {t(`lv.status.${c.status}`)}</span></summary>
              <div className="mt-2 space-y-2 pl-4">
                {!c.by && c.status === "DRAFT" && <p className="text-xs text-slate-500">{t("lv.draftNote")}</p>}
                {res && !res.ok && <p className="font-mono text-xs">{t("lv.got")}: {JSON.stringify(res.got)}</p>}
                {expert && <div className="flex flex-wrap gap-3">
                  {c.status === "DRAFT" && !c.mine && <ActionForm action={ops.bind(null, "goldenDecide")} submit={t("lv.approve")}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="action" value="APPROVE" /></ActionForm>}
                  <ActionForm action={ops.bind(null, "goldenDecide")} ghost submit={t("lv.retire")}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="action" value="RETIRE" /></ActionForm>
                </div>}
                {caseForm(c)}
              </div>
            </details>
          );
        })}
        <details className="border-t border-slate-100 pt-2"><summary className="cursor-pointer text-[var(--brand)] underline">{t("lv.new")}</summary>{caseForm()}</details>
      </section>

      <section className="card space-y-3">
        <div><h2 className="text-base font-semibold">{t("lv.tag")}</h2><p className="text-slate-600">{t("lv.tagLead")}</p></div>
        {rubrics.map((r) => (
          <details key={r.id} className="border-t border-slate-100 pt-2">
            <summary className="cursor-pointer"><b>{r.code}</b> {r.title} <span className="text-xs text-slate-500">· {[...r.families, ...r.components].map(ev).join(", ") || "—"}</span></summary>
            <p className="mt-1 text-xs text-slate-500">{r.tasks.join(", ")}</p>
            {tag && <ActionForm action={ops.bind(null, "rubricEvidence")} submit={t("wk.save")} className="mt-2 space-y-2">
              <input type="hidden" name="id" value={r.id} />
              {([["families", FAMILIES, r.families], ["components", COMPONENTS, r.components]] as const).map(([name, all, on]) => (
                <fieldset key={name} className="flex flex-wrap gap-x-4 gap-y-1"><legend className="font-medium">{t(name === "families" ? "lv.families" : "lv.components")}</legend>{all.map((x) => <label key={x} className="flex items-center gap-1"><input type="checkbox" name={name} value={x} defaultChecked={on.includes(x)} /> {ev(x)}</label>)}</fieldset>
              ))}
            </ActionForm>}
          </details>
        ))}
      </section>
    </div>
  );
}
