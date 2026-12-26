import Link from "next/link";
import { requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { vnDate } from "@/lib/ops/dates";
import { CONFLICT_TYPES, type Criterion } from "@/lib/ops/shared";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { LevelPicks } from "../../level-picks";
import { ops } from "../../ops";

type Me = {
  authorised_until: string | null; calibrated_until: string | null; trainings: { title: string; completed_on: string; hours: number | null }[];
  conflicts: { id: string; type: string; party: string | null; org: string | null; at: string; paper: boolean }[]; orgs: { code: string; name: string }[];
  rounds: { id: string; title: string; max_deviation: number; max_failed: number; status: string; passed: boolean;
    samples: { sample_id: string; no: number; body: string; criteria: Criterion[] | null; mine: Record<string, string> | null; deviation: number | null; expected: Record<string, string> | null; commentary: string | null }[] }[];
};

export default async function Calibration() {
  await requireRole(["RATER", "CHIEF_RATER", "MODERATOR"]);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_rater_me");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const m = data as Me;
  return (
    <div className="mx-auto max-w-3xl space-y-5 text-sm">
      <Link href="/quan-tri/cham-thi" className="text-[var(--brand)] underline">{t("wk.back")}</Link>
      <div><h1 className="text-2xl font-bold">{t("mr.mine")}</h1><p className="mt-1 text-slate-600">{t("mr.meLead")}</p></div>
      <section className="card space-y-1">
        <p>{t("mr.auth")}: <b>{m.authorised_until ? vnDate(locale, m.authorised_until) : t("mr.authNone")}</b></p>
        <p>{t("mr.calib")}: <b>{m.calibrated_until ? vnDate(locale, m.calibrated_until) : t("mr.calibNone")}</b></p>
        {m.trainings.length > 0 && <p>{t("mr.trainings")}: {m.trainings.map((x) => `${x.title} (${vnDate(locale, x.completed_on)})`).join(", ")}</p>}
      </section>
      <section className="card space-y-4">
        <h2 className="text-base font-semibold">{t("mr.rounds")}</h2>
        {!m.rounds.length && <p className="text-slate-500">{t("mr.noRounds")}</p>}
        {m.rounds.map((r) => (
          <div key={r.id} className="space-y-3 border-t border-slate-100 pt-3">
            <p><b>{r.title}</b> <span className="badge">{t(r.passed ? "mr.pass" : r.status === "OPEN" ? "mr.opened" : "mr.closed")}</span></p>
            <p className="text-slate-600">{t("mr.rule", { d: r.max_deviation, f: r.max_failed })} {t("mr.once")}</p>
            {r.samples.map((s) => (
              <details key={s.sample_id} className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer font-medium">{t("mr.paper", { n: s.no })}{s.deviation !== null && <span className={`ml-2 ${s.deviation <= r.max_deviation ? "text-emerald-700" : "text-red-700"}`}>{t("mr.dev", { n: s.deviation })}</span>}</summary>
                <pre className="my-3 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3">{s.body}</pre>
                {s.expected ? (
                  <div className="space-y-2">
                    <table className="tbl"><thead><tr><th /><th>{t("mr.you")}</th><th>{t("mr.std")}</th></tr></thead><tbody>{Object.entries(s.expected).map(([k, v]) => <tr key={k}><td>{k}</td><td className={s.mine?.[k] === v ? "" : "font-semibold text-amber-800"}>{s.mine?.[k]}</td><td>{v}</td></tr>)}</tbody></table>
                    <p className="whitespace-pre-line">{s.commentary}</p>
                  </div>
                ) : r.status === "OPEN" && s.criteria && (
                  <ActionForm action={ops.bind(null, "calibMark")} submit={t("mr.send")}><input type="hidden" name="id" value={s.sample_id} /><LevelPicks criteria={s.criteria} pick="—" /></ActionForm>
                )}
              </details>
            ))}
          </div>
        ))}
      </section>
      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("mr.conflicts")}</h2>
        {!m.conflicts.length && <p className="text-slate-500">{t("wk.none")}</p>}
        {m.conflicts.map((c) => <p key={c.id}>{t(`mr.ct.${c.type}` as MessageKey)}: {c.paper ? t("mr.onePaper") : [c.party, m.orgs.find((o) => o.code === c.org)?.name ?? c.org].filter(Boolean).join(" · ")} <span className="text-xs text-slate-500">{vnDate(locale, c.at)}</span></p>)}
        <details className="border-t border-slate-100 pt-3"><summary className="cursor-pointer font-medium text-[var(--brand)]">{t("mr.addConflict")}</summary>
          <ActionForm action={ops.bind(null, "conflict")} submit={t("mr.declare")} className="mt-3 space-y-3">
            <label className="block">{t("wk.an.type")}<select name="type" className="input mt-1">{CONFLICT_TYPES.map((x) => <option key={x} value={x}>{t(`mr.ct.${x}`)}</option>)}</select></label>
            <label className="block">{t("mr.party")}<input name="party" maxLength={300} className="input mt-1" /></label>
            <label className="block">{t("mr.org")}<select name="org" className="input mt-1"><option value="">{t("mr.orgNone")}</option>{m.orgs.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select></label>
            <label className="block">{t("mr.note")}<textarea name="note" maxLength={2000} className="input mt-1" /></label>
          </ActionForm>
        </details>
      </section>
    </div>
  );
}
