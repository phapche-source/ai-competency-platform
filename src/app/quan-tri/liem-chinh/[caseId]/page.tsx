import Link from "next/link";
import { notFound } from "next/navigation";
import { CHECKIN_ROLES, requireRole } from "@/lib/auth";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { UUID } from "@/lib/rpc-error";
import type { CaseDetail } from "../shared";
import { ProposeForm, SignForms, StepForm } from "./forms";

export default async function CasePage({ params }: { params: Promise<{ caseId: string }> }) {
  await requireRole(CHECKIN_ROLES);
  const { caseId } = await params;
  if (!UUID.test(caseId)) notFound();
  const [{ t, locale }, r] = await Promise.all([getT(), readRpc<CaseDetail>("app_case", { p_id: caseId })]);
  if (r.error !== undefined) return <p className="card text-red-700">{r.error}</p>;
  const c = r.data;
  const at = (d: string) => new Date(d).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
  const verdict = (s: string) => t(s === "upheld" ? "ew.upheld" : "ew.dismissed");
  return (
    <div className="space-y-5 text-sm">
      <Link href="/quan-tri/liem-chinh" className="text-[var(--brand)] underline">{t("ew.caseBack")}</Link>
      <section className="card space-y-2">
        <h1 className="text-xl font-bold">{t(`ew.inc.${c.type}` as "ew.inc.OTHER")}</h1>
        <p>{c.session.name} · <Link className="font-mono text-xs text-[var(--brand)] underline" href={`/quan-tri/giam-sat/${c.session.id}`}>{c.session.code}</Link> · {t(`ew.incSev.${c.severity}` as "ew.incSev.low")} · <b>{t(`ew.incSt.${c.status}`)}</b></p>
        <p className="text-slate-600">{t("ew.caseBlocks")}</p>
        {c.decision && (
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <p className="font-semibold">{verdict(c.status)}</p><p className="whitespace-pre-line">{c.decision}</p>
            <p className="text-xs text-slate-600">{[c.rule, c.signers.length && t("ew.caseSigners", { names: c.signers.join(", ") }), c.appeal_deadline && t("cs.appeal", { date: new Date(c.appeal_deadline).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) })].filter(Boolean).join(" · ")}</p>
          </div>
        )}
      </section>
      {c.status === "open" && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="card space-y-3"><h2 className="font-semibold">{t("ew.toCase")}</h2><p className="text-slate-600">{t("ew.toCaseLead")}</p><StepForm id={c.id} step="ESCALATED" submit={t("ew.toCase")} label={t("desk.reason")} /></section>
          <section className="card space-y-3"><h2 className="font-semibold">{t("ew.closeInc")}</h2><p className="text-slate-600">{t("ew.closeIncLead")}</p><StepForm id={c.id} step="CLOSED" submit={t("ew.closeInc")} label={t("ew.closeHow")} ghost /></section>
        </div>
      )}
      {c.status === "reviewing" && (
        <>
          <section className="card space-y-3">
            <h2 className="font-semibold">1. {t("ew.tell")}</h2>
            <p className="text-slate-600">{c.notified_at ? t("ew.toldAt", { at: at(c.notified_at) }) : t("ew.tellLead")}</p>
            <StepForm id={c.id} step="NOTIFIED" submit={t(c.notified_at ? "ew.tellMore" : "ew.tell")} label={t("ew.tellWhat")} rows={5} ghost={!!c.notified_at} />
          </section>
          <section className="card space-y-3">
            <h2 className="font-semibold">2. {t("ew.propose")}</h2>
            {c.proposal ? (
              <>
                <div className="rounded-lg bg-slate-50 px-3 py-2"><p className="font-semibold">{verdict(c.proposal.status)}</p><p className="whitespace-pre-line">{c.proposal.decision}</p><p className="text-xs text-slate-600">{c.proposal.rule} · {c.proposal.by} · {at(c.proposal.at)}</p></div>
                {c.can_sign ? <SignForms id={c.id} /> : <p className="text-amber-800">{t("ew.waitSecond")}</p>}
              </>
            ) : c.notified_at ? <ProposeForm id={c.id} rule={c.rule_version} /> : <p className="text-slate-600">{t("ew.proposeWait")}</p>}
          </section>
        </>
      )}
      <section className="card space-y-3">
        <h2 className="font-semibold">{t("ew.evidence")}</h2>
        {c.evidence.length ? <ul className="space-y-1">{c.evidence.map((e, i) => <li key={i}>{e.text} <span className="text-xs text-slate-500">{e.by} · {at(e.at)}</span></li>)}</ul> : <p className="text-slate-600">{t("ew.evidenceNone")}</p>}
        {(c.status === "open" || c.status === "reviewing") && <StepForm id={c.id} step="NOTE" submit={t("ew.evidenceAdd")} label={t("ew.evidenceWhat")} ghost />}
      </section>
      <section className="card space-y-2">
        <h2 className="font-semibold">{t("ew.caseLog")}</h2>
        <ol className="space-y-2">{c.log.map((l, i) => <li key={i}><span className="text-xs text-slate-500">{at(l.at)}{l.by ? ` · ${l.by}` : ""}</span><p><b>{t(`ew.log.${l.kind}` as "ew.log.OPENED")}</b>{l.body ? `: ${l.body.replace(/^(upheld|dismissed): /, (m) => `${verdict(m.slice(0, -2))}. `)}` : ""}</p></li>)}</ol>
      </section>
    </div>
  );
}
