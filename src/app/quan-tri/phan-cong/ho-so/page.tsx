import Link from "next/link";
import { hasAnyRole, requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { vnDate } from "@/lib/ops/dates";
import { LEVELS } from "@/lib/ops/shared";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { POPULATIONS } from "../../nhiem-vu/shared";
import { ops } from "../../ops";

type Rater = {
  rater_id: string; code: string; name: string; email: string; active: boolean; specialty: string | null; populations: string[]; levels: string[]; authorised_until: string | null; note: string | null; calibrated_until: string | null;
  trainings: { id: string; title: string; provider: string | null; completed_on: string; hours: number | null; result: string | null }[];
  conflicts: { id: string; type: string; party: string | null; org: string | null; candidate: string | null; note: string | null; at: string; status: string }[];
};
type Data = {
  require_calibration: boolean; raters: Rater[]; samples: { id: string; title: string; rubric: string }[];
  agreement: { pairs: number; exact: number | null; adjacent: number | null; kappa: number | null; raters: Record<string, { pairs: number; exact: number; bias: number }> };
  rounds: { id: string; title: string; status: string; opened_at: string; max_deviation: number; max_failed: number; samples: number; results: { code: string; done: number; failed: number; passed: boolean }[] }[];
};

export default async function RaterFiles() {
  const user = await requireRole(["PRODUCT_OWNER", "CHIEF_RATER", "EXAM_OPS", "PSYCHOMETRIC_LEAD", "EXAM_BOARD"]);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_rater_files_console");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as Data;
  const ai = await supabase.rpc("app_ai_marking_state");
  const grant = hasAnyRole(user, ["PRODUCT_OWNER", "CHIEF_RATER"]), train = hasAnyRole(user, ["PRODUCT_OWNER", "CHIEF_RATER", "EXAM_OPS"]), calib = hasAnyRole(user, ["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD"]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
  const boxes = (name: string, all: readonly string[], on: string[]) => <span className="flex flex-wrap gap-3">{all.map((x) => <label key={x} className="flex gap-1"><input type="checkbox" name={name} value={x} defaultChecked={on.includes(x)} />{x}</label>)}</span>;
  const toggle = (action: string, title: MessageKey, on: boolean, text: MessageKey, may: boolean) => (
    <section className="card flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-base font-semibold">{t(title)}</h2><p className="text-slate-600">{t(text)}</p></div>
      {may && <ActionForm action={ops.bind(null, action)} submit={t(on ? "mr.turnOff" : "mr.turnOn")} ghost><input type="hidden" name="on" value={on ? "0" : "1"} /></ActionForm>}
    </section>
  );
  return (
    <div className="space-y-5 text-sm">
      <Link href="/quan-tri/phan-cong" className="text-[var(--brand)] underline">{t("wk.back")}</Link>
      <div><h1 className="text-2xl font-bold">{t("mr.files")}</h1><p className="mt-1 text-slate-600">{t("mr.filesLead")}</p></div>
      <section className="card space-y-2">
        <h2 className="text-base font-semibold">{t("mr.agree")}</h2>
        {!d.agreement.pairs ? <p className="text-slate-500">{t("mr.agreeNone")}</p> : (
          <><p>{t("mr.pairs", { n: d.agreement.pairs })}: <b>{d.agreement.exact}%</b> {t("mr.exact")}, <b>{d.agreement.adjacent}%</b> {t("mr.adj")}. {t("mr.kappa")}: <b>{d.agreement.kappa ?? "—"}</b></p><p className="text-xs text-slate-500">{t("mr.kappaHint")}</p></>
        )}
      </section>
      <section className="card space-y-4">
        {!d.raters.length && <p className="text-slate-500">{t("wk.none")}</p>}
        {d.raters.map((r) => {
          const late = r.authorised_until && r.authorised_until < today;
          const a = d.agreement.raters[r.rater_id];
          return (
            <article key={r.rater_id} className={`space-y-1 border-t border-slate-100 pt-3 first:border-0 first:pt-0 ${r.active ? "" : "opacity-60"}`}>
              <p><b>{r.code} · {r.name}</b> <span className="text-slate-500">{r.email}</span></p>
              <p>{t("mr.auth")}: <b className={late ? "text-red-700" : ""}>{r.authorised_until ? vnDate(locale, r.authorised_until) : t("mr.authNone")}{late ? ` (${t("mr.expired")})` : ""}</b> · {t("mr.calib")}: <b>{r.calibrated_until ? vnDate(locale, r.calibrated_until) : t("mr.calibNone")}</b>{r.populations.length ? ` · ${r.populations.join(", ")}` : ""}{r.levels.length ? ` · ${r.levels.join(", ")}` : ""}</p>
              {(r.specialty || r.note) && <p className="text-slate-600">{[r.specialty, r.note].filter(Boolean).join(" · ")}</p>}
              {a && <p className="text-slate-600">{t("mr.bias", { b: a.bias > 0 ? `+${a.bias}` : a.bias, e: a.exact })}</p>}
              {r.trainings.map((x) => <p key={x.id} className="text-xs text-slate-600">{vnDate(locale, x.completed_on)} · {[x.title, x.provider, x.hours && `${x.hours} h`, x.result].filter(Boolean).join(" · ")}</p>)}
              {r.conflicts.map((c) => <p key={c.id} className="text-xs text-amber-800">{t(`mr.ct.${c.type}` as MessageKey)}: {[c.candidate, c.party, c.org, c.note].filter(Boolean).join(" · ")}</p>)}
              <div className="flex flex-wrap gap-4 pt-1">
                {grant && (
                  <Modal label={t("mr.grant")} title={`${t("mr.grant")} · ${r.code}`}>
                    <ActionForm action={ops.bind(null, "fileSave")} submit={t("wk.save")}>
                      <input type="hidden" name="id" value={r.rater_id} />
                      <label className="block">{t("mr.until")}<input type="date" name="until" defaultValue={r.authorised_until ?? ""} className="input mt-1" /></label>
                      <div>{t("mr.pops")}{boxes("populations", POPULATIONS, r.populations)}</div>
                      <div>{t("mr.lvls")}{boxes("levels", LEVELS, r.levels)}</div>
                      <label className="block">{t("mr.specialty")}<input name="specialty" maxLength={500} defaultValue={r.specialty ?? ""} className="input mt-1" /></label>
                      <label className="block">{t("mr.note")}<textarea name="note" maxLength={2000} defaultValue={r.note ?? ""} className="input mt-1" /></label>
                    </ActionForm>
                  </Modal>
                )}
                {train && (
                  <Modal label={t("mr.addTraining")} title={`${t("mr.addTraining")} · ${r.code}`}>
                    <ActionForm action={ops.bind(null, "trainingAdd")} submit={t("wk.save")}>
                      <input type="hidden" name="id" value={r.rater_id} />
                      <label className="block">{t("mr.tTitle")}<input name="title" required maxLength={300} className="input mt-1" /></label>
                      <label className="block">{t("mr.tProvider")}<input name="provider" maxLength={300} className="input mt-1" /></label>
                      <label className="block">{t("mr.tOn")}<input type="date" name="on" required max={today} className="input mt-1" /></label>
                      <label className="block">{t("mr.tHours")}<input name="hours" type="number" min={0} max={1000} step="0.5" className="input mt-1" /></label>
                      <label className="block">{t("mr.tResult")}<input name="result" maxLength={300} className="input mt-1" /></label>
                    </ActionForm>
                  </Modal>
                )}
              </div>
            </article>
          );
        })}
      </section>
      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("mr.rounds")}</h2>
        {!d.rounds.length && <p className="text-slate-500">{t("mr.noRounds")}</p>}
        {d.rounds.map((r) => (
          <article key={r.id} className="space-y-1 border-t border-slate-100 pt-3">
            <p><b>{r.title}</b> <span className="badge">{t(r.status === "OPEN" ? "mr.opened" : "mr.closed")}</span></p>
            <p className="text-slate-600">{t("mr.smp")}: {r.samples}. {t("mr.rule", { d: r.max_deviation, f: r.max_failed })}</p>
            {r.results.map((x) => <p key={x.code}>{t("mr.resultLine", { code: x.code, done: x.done, failed: x.failed })} <span className={x.passed ? "text-emerald-700" : "text-amber-800"}>{t(x.passed ? "mr.pass" : "mr.notYet")}</span></p>)}
            {calib && r.status === "OPEN" && <ActionForm action={ops.bind(null, "calibClose")} submit={t("mr.closeRound")} ghost><input type="hidden" name="id" value={r.id} /></ActionForm>}
          </article>
        ))}
        {calib && (
          <details className="border-t border-slate-100 pt-3"><summary className="cursor-pointer font-medium text-[var(--brand)]">{t("mr.newRound")}</summary>
            {!d.samples.length ? <p className="mt-2 text-slate-600">{t("mr.rNoSamples")} <Link className="text-[var(--brand)] underline" href="/quan-tri/rubric">{t("mr.nav")}</Link></p> : (
              <ActionForm action={ops.bind(null, "calibOpen")} submit={t("mr.newRound")} className="mt-3 space-y-3">
                <label className="block">{t("mr.rTitle")}<input name="title" required maxLength={200} className="input mt-1" /></label>
                <fieldset><legend>{t("mr.rSamples")}</legend>{d.samples.map((s) => <label key={s.id} className="flex gap-2"><input type="checkbox" name="samples" value={s.id} />{s.title} <span className="font-mono text-xs text-slate-500">{s.rubric}</span></label>)}</fieldset>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label>{t("mr.rDev")}<input name="dev" type="number" min={0} max={3} defaultValue={1} required className="input mt-1" /></label>
                  <label>{t("mr.rFailed")}<input name="failed" type="number" min={0} max={19} defaultValue={0} required className="input mt-1" /></label>
                  <label>{t("mr.rMonths")}<input name="months" type="number" min={1} max={36} defaultValue={12} required className="input mt-1" /></label>
                </div>
              </ActionForm>
            )}
          </details>
        )}
      </section>
      {toggle("calibRequire", "mr.require", d.require_calibration, d.require_calibration ? "mr.requireOn" : "mr.requireOff", hasAnyRole(user, ["PRODUCT_OWNER", "EXAM_BOARD"]))}
      {toggle("aiSwitch", "mr.aiSwitch", !!ai.data, ai.data ? "mr.aiOn" : "mr.aiOff", hasAnyRole(user, ["PRODUCT_OWNER"]))}
    </div>
  );
}
