import Link from "next/link";
import { notFound } from "next/navigation";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { vnTime } from "@/lib/ops/dates";
import { LEVELS } from "@/lib/ops/shared";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { ops } from "../../ops";

type Result = { level: string; experts: number; mean: number; median: number; sd: number | null; min: number; max: number };
type Proposal = { cuts: Record<string, number>; floors: Record<string, Record<string, string>>; weights: Record<string, Record<string, string>>; rationale: string };
type Page = {
  id: string; title: string; population: string | null; version: string; status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED"; notes: string | null; proposal: Proposal | null; mine: boolean; open_round: number | null; is_expert: boolean;
  specs: { level: string; pass: number }[]; parts: { level: string; seq: number; vi: string; en: string; marks: number }[]; my_marks: Record<string, number>;
  experts: { id: string; name: string; role: string | null; organisation: string | null; me: boolean; done: boolean }[];
  rounds: { no: number; status: string; rationale: string | null; results: Result[] | null; sent: number }[];
  signers: { name: string; note: string | null; at: string }[]; log: { action: string; by: string; at: string }[];
};
const flat = (o?: Record<string, string>) => Object.entries(o ?? {}).map(([k, v]) => `${k}:${v}`).join(", ");

export default async function StandardSetting({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_std_page", { p_id: id });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  if (!data) notFound();
  const x = data as Page, draft = x.status === "DRAFT", lead = hasAnyRole(user, ["PSYCHOMETRIC_LEAD", "EXAM_BOARD"]), board = hasAnyRole(user, ["EXAM_BOARD"]);
  const last = [...x.rounds].reverse().find((r) => r.results), hid = <input type="hidden" name="id" value={id} />;
  return (
    <div className="space-y-5 text-sm">
      <div><Link href="/quan-tri/chuan-bac" className="text-[var(--brand)] underline">{t("wk.back")}</Link><h1 className="text-2xl font-bold">{x.title}</h1>
        <p className="mt-1 text-slate-600"><span className="badge">{t(`lv.status.${x.status}` as MessageKey)}</span> {[x.population, t("lv.version", { n: x.version })].filter(Boolean).join(" · ")}</p>{x.notes && <p className="mt-1 whitespace-pre-line">{x.notes}</p>}</div>

      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("lv.experts")}</h2>
        {x.experts.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center gap-3"><span><b>{e.name}</b>{[e.role, e.organisation].filter(Boolean).map((y) => ` · ${y}`).join("")}</span>{x.open_round && <span className="badge">{t(e.done ? "lv.sent" : "lv.notSent")}</span>}
            {lead && draft && !x.rounds.length && <ActionForm action={ops.bind(null, "stdExpert")} ghost submit={t("lv.remove")} className="">{hid}<input type="hidden" name="expert" value={e.id} /></ActionForm>}</div>
        ))}
        {lead && draft && (
          <ActionForm action={ops.bind(null, "stdExpert")} submit={t("lv.add")} className="space-y-3 border-t border-slate-100 pt-3">{hid}
            <div className="grid gap-3 sm:grid-cols-2"><label>{t("lv.expName")}<input name="name" required maxLength={120} className="input mt-1" /></label><label>{t("lv.expEmail")}<input name="email" type="email" required className="input mt-1" /></label><label>{t("lv.expRole")}<input name="role" maxLength={200} className="input mt-1" /></label><label>{t("lv.expOrg")}<input name="organisation" maxLength={200} className="input mt-1" /></label></div>
          </ActionForm>
        )}
      </section>

      {x.is_expert && x.open_round && (
        <section className="card space-y-3">
          <h2 className="text-base font-semibold">{t("lv.myMarks")}: {t("lv.roundNo", { n: x.open_round })}</h2><p className="text-slate-600">{t("lv.myLead")}</p>
          <ActionForm action={ops.bind(null, "stdJudge")} submit={t("lv.send")} className="space-y-4">{hid}
            {LEVELS.map((l) => <fieldset key={l} className="space-y-2"><legend className="font-semibold">{l}</legend>
              {x.parts.filter((p) => p.level === l).map((p) => <label key={p.seq} className="flex flex-wrap items-center gap-2"><input name={`${l}:${p.seq}`} type="number" min={0} max={100} step="any" defaultValue={x.my_marks[`${l}:${p.seq}`]} className="input !w-24" /> <span>% · {locale === "vi" ? p.vi || p.en : p.en} <span className="text-slate-500">({t("lv.partMarks", { n: p.marks })})</span></span></label>)}
            </fieldset>)}
          </ActionForm>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("lv.rounds")}</h2>
        {x.rounds.map((r) => (
          <div key={r.no} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
            <h3 className="font-semibold">{t("lv.roundNo", { n: r.no })}</h3>{r.rationale && <p className="whitespace-pre-line text-slate-600">{r.rationale}</p>}
            {!r.results ? <p>{t("lv.openNow", { n: r.sent })}</p> : (
              <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>{t("lv.level")}</th><th>{t("lv.experts")}</th><th>{t("lv.mean")}</th><th>{t("lv.median")}</th><th>{t("lv.sd")}</th><th>{t("lv.range")}</th><th>{t("lv.now")}</th></tr></thead>
                <tbody>{r.results.map((y) => <tr key={y.level}><td>{y.level}</td><td>{y.experts}</td><td>{y.mean}%</td><td>{y.median}%</td><td>{y.sd ?? "—"}</td><td>{y.min}–{y.max}%</td><td>{x.specs.find((s) => s.level === y.level)?.pass}%</td></tr>)}</tbody></table></div>
            )}
          </div>
        ))}
        {lead && draft && (
          <ActionForm key={x.open_round ?? 0} action={ops.bind(null, "stdRound")} submit={t(x.open_round ? "lv.closeRound" : "lv.openRound")} className="space-y-2">{hid}<input type="hidden" name="action" value={x.open_round ? "CLOSE" : "OPEN"} />
            <label className="block">{t("lv.roundNote")}<textarea name="note" maxLength={4000} className="input mt-1" /></label>
          </ActionForm>
        )}
      </section>

      {lead && draft && !x.open_round && last && (
        <section className="card space-y-3">
          <h2 className="text-base font-semibold">{t("lv.proposal")}</h2>
          <ActionForm action={ops.bind(null, "stdPropose")} submit={t("lv.submit")} className="space-y-4">{hid}
            {LEVELS.map((l) => <fieldset key={l} className="grid gap-3 sm:grid-cols-3"><legend className="font-semibold">{l}</legend>
              <label>{t("lv.cuts")}<input name={`cut:${l}`} type="number" min={1} max={100} step="any" defaultValue={x.proposal?.cuts[l] ?? last.results?.find((r) => r.level === l)?.median} className="input mt-1" /></label>
              <label>{t("lv.floorsIn")}<input name={`floor:${l}`} maxLength={500} defaultValue={flat(x.proposal?.floors[l])} className="input mt-1" /></label>
              <label>{t("lv.weights")}<input name={`weight:${l}`} maxLength={500} defaultValue={flat(x.proposal?.weights[l])} className="input mt-1" /></label></fieldset>)}
            <label className="block">{t("lv.rationale")}<textarea name="rationale" required minLength={30} maxLength={4000} defaultValue={x.proposal?.rationale} className="input mt-1 min-h-24" /></label>
          </ActionForm>
        </section>
      )}

      {!draft && x.proposal && (
        <section className="card space-y-3">
          <h2 className="text-base font-semibold">{t("lv.proposal")}</h2>
          {x.status === "APPROVED" && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">{t("lv.notInForce")}</p>}
          <ul className="space-y-1">{Object.keys(x.proposal.cuts).sort().map((l) => <li key={l}><b>{l}</b>: {x.proposal!.cuts[l]}%{[flat(x.proposal!.floors[l]), flat(x.proposal!.weights[l])].filter(Boolean).map((y) => ` · ${y}`).join("")}</li>)}</ul>
          <p className="whitespace-pre-line">{x.proposal.rationale}</p>
          {x.signers.map((s) => <p key={s.at} className="text-emerald-700">✓ {t("wk.by", { name: s.name, at: vnTime(locale, s.at) })}{s.note && ` · ${s.note}`}</p>)}
          {board && x.status === "PENDING_APPROVAL" && <div className="grid gap-4 sm:grid-cols-2">
            {!x.mine && <ActionForm action={ops.bind(null, "stdSign")} submit={t("lv.sign")}>{hid}<input type="hidden" name="accept" value="1" /><label className="block">{t("lv.signNote")}<textarea name="note" maxLength={2000} className="input mt-1" /></label></ActionForm>}
            <ActionForm action={ops.bind(null, "stdSign")} ghost submit={t("lv.sendBack")}>{hid}<label className="block">{t("lv.reason")}<textarea name="note" required minLength={10} maxLength={2000} className="input mt-1" /></label></ActionForm>
          </div>}
        </section>
      )}
      <details className="card"><summary className="cursor-pointer font-semibold">{t("lv.stdLog")}</summary><ul className="mt-2 space-y-1">{x.log.map((l, i) => <li key={i}>{vnTime(locale, l.at)} · {l.action} · {l.by}</li>)}</ul></details>
    </div>
  );
}
