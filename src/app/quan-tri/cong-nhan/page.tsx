import Link from "next/link";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Area, Badge, Pick, vnDate } from "@/components/fields";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { claimRplAction, decideRplAction, reviewRplAction } from "@/lib/learn/actions";
import { RPL_ROLES, type RplAdmin } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";

const OUTCOMES = ["RECOGNISED", "MORE_EVIDENCE", "NOT_RECOGNISED"];

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await requireRole(RPL_ROLES);
  const { id } = await searchParams;
  const [{ t }, { data, error }] = await Promise.all([getT(), rpc<RplAdmin[]>("app_rpl_admin", id && UUID.test(id) ? { p_id: id } : {})]);
  const one = id ? data?.[0] : undefined;
  const outcomes = OUTCOMES.map((x) => ({ value: x, label: t(`ln.o${x}` as MessageKey) }));
  const isAssessor = hasAnyRole(user, ["RATER", "CHIEF_RATER", "MODERATOR", "SME_REVIEWER"]);
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("ln.raTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("ln.raLead")}</p></div>
      {error && <p className="card text-red-700">{error}</p>}
      {id && <Link href="/quan-tri/cong-nhan" className="text-sm text-[var(--brand)]">← {t("ln.raNav")}</Link>}
      {!data?.length && <p className="card text-sm text-slate-500">{t("ln.raNone")}</p>}
      {!id && data?.map((c) => (
        <section key={c.id} className="card flex flex-wrap items-center gap-3 text-sm">
          <Link className="font-semibold text-[var(--brand)] hover:underline" href={`/quan-tri/cong-nhan?id=${c.id}`}>{c.code}</Link><Badge>{c.framework_code} · {c.level_code}</Badge>
          <Badge tone={c.status === "DECIDED" ? "good" : "warn"}>{c.outcome ? t(`ln.o${c.outcome}` as MessageKey) : t(`ln.s${c.status}` as MessageKey)}</Badge><span className="text-slate-500">{vnDate(c.submitted_at)} · {t("ln.rplDone", { n: c.reviews_done })}</span>
          {isAssessor && !c.mine && c.status === "SUBMITTED" && c.assessors < 2 && <ActionForm action={claimRplAction} ghost submit={t("ln.raClaim")} className="ml-auto"><input type="hidden" name="id" value={c.id} /></ActionForm>}
        </section>
      ))}
      {one && <>
        <section className="card space-y-4 text-sm">
          <p className="flex flex-wrap gap-2"><b className="text-lg">{one.code}</b><Badge>{one.framework_code} · {one.level_code}</Badge></p>
          <p className="whitespace-pre-line">{one.statement}</p>
          {one.evidence.map((e) => (
            <div key={e.domain_code + e.entry_id} className="rounded-lg border border-slate-200 p-3"><Badge>{e.domain_code}</Badge> <b>{e.entry.title}</b><p className="mt-1 whitespace-pre-line">{e.entry.description}</p>
              {e.entry.evidence_ref && /^https?:\/\//i.test(e.entry.evidence_ref) && <a className="break-all text-[var(--brand)] underline" target="_blank" rel="noopener noreferrer" href={e.entry.evidence_ref}>{e.entry.evidence_ref}</a>}
              {e.entry.ai_declaration && <p className="mt-1 text-slate-500">{t("ln.pfAi")}: {e.entry.ai_declaration}</p>}</div>
          ))}
        </section>
        {one.mine && !one.mine.submitted && one.status === "SUBMITTED" && (
          <section className="card"><h2 className="mb-3 font-semibold">{t("ln.raRate")}</h2>
            <ActionForm action={reviewRplAction} submit={t("ln.raSend")} className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="id" value={one.id} />
              {[...new Set(one.evidence.map((e) => e.domain_code))].map((d) => <Pick key={d} name={`r:${d}`} required label={t("ln.domain", { d })} empty="" options={["MET", "PARTIAL", "NOT"].map((x) => ({ value: x, label: t(`ln.r${x}` as MessageKey) }))} />)}
              <Pick name="recommendation" required label={t("ln.raRec")} empty="" options={outcomes} />
              <Area className="sm:col-span-2" name="comment" required minLength={10} label={t("ln.raComment")} />
            </ActionForm></section>
        )}
        {one.mine?.submitted && <p className="card text-sm">{t("ln.raSent")}</p>}
        {one.reviews && <section className="card space-y-3 text-sm"><h2 className="font-semibold">{t("ln.raOthers")}</h2>{one.reviews.map((r, i) => <div key={i} className="rounded-lg bg-slate-50 p-3"><b>{t(`ln.o${r.recommendation}` as MessageKey)}</b><p>{Object.entries(r.ratings).sort().map(([d, v]) => `${d}: ${t(`ln.r${v}` as MessageKey)}`).join(" · ")}</p><p className="mt-1">{r.comment}</p></div>)}</section>}
        {one.can_decide && one.status === "SUBMITTED" && one.reviews_done >= 2 && (
          <section className="card"><ActionForm action={decideRplAction} submit={t("ln.raDecide")} className="space-y-3"><input type="hidden" name="id" value={one.id} /><Pick name="outcome" required empty="" label={t("ln.raDecide")} options={outcomes} /><Area name="note" required minLength={10} label={t("ln.raDecideNote")} /></ActionForm></section>
        )}
        {one.decision_note && <p className="card text-sm">{one.decision_note}</p>}
      </>}
    </div>
  );
}
