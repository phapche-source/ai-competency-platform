import Link from "next/link";
import { notFound } from "next/navigation";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { UUID } from "@/lib/rpc-error";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { cloneBlueprint, stepBlueprint } from "../actions";
import { BP_EDITORS, DIFFS, DOMAINS, LEVELS } from "../shared";
import { BlueprintEditor } from "./editor";

export type Supply = { dom: string; l: number; d: string | null; active: number; pilot: number; work: number; anchor: number };
type Bp = { id: string; code: string; f: string | null; title: string; version: string; total: number; minutes: number; status: string; reason: string | null; from: string | null; live: boolean; used: boolean; mine: boolean; i_approved: boolean; by: string | null; approver: string | null; problems: string[];
  cells: { dom: string; l: number; d: string | null; n: number; a: number }[]; supply: Supply[]; rules: { code: string; params: Record<string, unknown>; hard: boolean }[]; history: { action: string; note: string | null; by: string | null; at: string }[] };
const NEXT: Record<string, string[]> = { DRAFT: ["UNDER_REVIEW"], UNDER_REVIEW: ["APPROVED", "DRAFT"], APPROVED: ["SEALED"], SEALED: ["PUBLISHED"] };

export default async function BlueprintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pool?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [{ id }, { pool }, { t, locale }] = await Promise.all([params, searchParams, getT()]);
  if (!UUID.test(id)) notFound();
  const { data: b, error } = await readRpc<Bp>("app_bp_get", { p_id: id });
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const canEdit = hasAnyRole(user, BP_EDITORS), trial = pool === "all";
  const steps = [...(NEXT[b.status] ?? []), ...(!b.live && b.status !== "RETIRED" ? ["RETIRED"] : [])];
  // Feasibility per cell: items ready now, or also those that are only in trial.
  const rows = DOMAINS.flatMap((dom) => LEVELS.flatMap((l) => [...DIFFS, null].flatMap((d) => {
    const need = b.cells.filter((c) => c.dom === dom && c.l === l && c.d === d).reduce((a, c) => a + c.n, 0);
    if (!need) return [];
    const s = b.supply.filter((x) => x.dom === dom && x.l === l && (d === null || x.d === d)).reduce((a, x) => ({ active: a.active + x.active, pilot: a.pilot + x.pilot, work: a.work + x.work }), { active: 0, pilot: 0, work: 0 });
    return [{ dom, l, d, need, ...s, have: s.active + (trial ? s.pilot : 0) }];
  })));
  const short = rows.filter((r) => r.have < r.need), missing = short.reduce((a, r) => a + r.need - r.have, 0);
  return (
    <div className="space-y-5">
      <Link href="/quan-tri/ma-tran" className="text-sm underline">← {t("acad.bp.title")}</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="break-words text-xl font-bold">{b.code}</h1><p className="text-sm text-slate-600">{b.title} · {t("acad.bp.meta", { n: b.total, m: b.minutes })} <span className="badge">{t(`acad.bp.st.${b.status}` as MessageKey)}</span></p>{b.approver && <p className="text-xs text-slate-500">{t("acad.approvedBy", { who: b.approver })}</p>}</div>
        {canEdit && <div className="flex gap-4">
          <Modal label={t("acad.bp.clone")} title={b.code}><p>{t("acad.bp.cloneHint")}</p><ActionForm action={cloneBlueprint} submit={t("acad.bp.clone")}><Hidden id={b.id} /><Field label={t("acad.bp.label")} name="label" required maxLength={20} hint={t("acad.bp.labelHint")} /><Area label={t("desk.reason")} name="reason" required /></ActionForm></Modal>
          {steps.length > 0 && <Modal label={t("acad.move")} title={b.code}><ActionForm action={stepBlueprint} submit={t("desk.save")}><Hidden id={b.id} /><Choice label={t("acad.out.move")} name="to" options={steps.map((s) => ({ value: s, label: t(`acad.bp.to.${s}` as MessageKey) }))} /><Area label={t("acad.note")} name="note" /><p className="text-xs text-slate-600">{t("acad.bp.stepHint")}</p></ActionForm></Modal>}
        </div>}
      </div>
      {b.problems.length > 0 && <ul className="card list-disc space-y-1 border-amber-300 bg-amber-50 pl-8 text-sm text-amber-900">{b.problems.map((p) => <li key={p}>{t(`acad.e.${p}` as MessageKey)}</li>)}</ul>}
      {b.used && b.status === "DRAFT" && <p className="card border-amber-300 bg-amber-50 text-sm text-amber-900">{t("acad.bp.usedNote")}</p>}
      <BlueprintEditor key={`${b.id}-${b.history.length}`} bp={{ id: b.id, title: b.title, total: b.total, minutes: b.minutes }} cells={b.cells.map((c) => ({ ...c, d: c.d ?? "" }))} editable={canEdit && b.status === "DRAFT" && !b.used} />
      <section className="card space-y-3 text-sm">
        <h2 className="font-semibold">{t("acad.bp.supply")}</h2>
        <p className={missing ? "text-amber-800" : "text-emerald-800"}>{missing ? t("acad.bp.short", { c: short.length, n: missing }) : t("acad.bp.enough")}</p>
        <Link className="text-xs underline" href={trial ? "?" : "?pool=all"}>{t(trial ? "acad.bp.poolActive" : "acad.bp.poolTrial")}</Link>
        <div className="max-h-[30rem] overflow-auto"><table className="tbl"><thead><tr><th>{t("acad.bp.cell")}</th><th>{t("acad.bp.need")}</th><th>{t("acad.bp.ready")}</th><th>{t("acad.bp.trial")}</th><th>{t("acad.bp.work")}</th><th>{t("acad.bp.times")}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={`${r.dom}${r.l}${r.d}`} className={r.have < r.need ? "bg-amber-50" : ""}><td>{r.dom} · L{r.l}{r.d && ` · ${t(`acad.diff.${r.d}` as MessageKey)}`}</td><td>{r.need}</td><td>{r.active}</td><td>{r.pilot}</td><td>{r.work}</td><td className="tabular-nums">{Math.floor((r.have / r.need) * 10) / 10}</td></tr>)}</tbody></table></div>
      </section>
      {b.rules.length > 0 && <section className="card text-sm"><h2 className="mb-2 font-semibold">{t("acad.bp.rules")}</h2><ul className="space-y-1">{b.rules.map((r) => <li key={r.code}><b>{r.code}</b> <span className="text-xs text-slate-600">{Object.entries(r.params).map(([k, v]) => `${k}: ${String(v)}`).join(", ")}</span></li>)}</ul></section>}
      {b.history.length > 0 && <section className="card text-sm"><h2 className="mb-2 font-semibold">{t("acad.bp.history")}</h2><ul className="space-y-1">{b.history.map((h, i) => <li key={i}>{t(`acad.bp.act.${h.action}` as MessageKey)} <span className="text-xs text-slate-500">{h.by} · {new Date(h.at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" })}</span>{h.note && `: ${h.note}`}</li>)}</ul></section>}
    </div>
  );
}
