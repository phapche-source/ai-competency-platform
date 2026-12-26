import Link from "next/link";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { KINDS, RULE_VIEW } from "@/lib/ops/levels";
import { vnTime } from "@/lib/ops/dates";
import { LEVELS } from "@/lib/ops/shared";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import { ops } from "../ops";
import { Reasons, type Reason } from "../reasons";
import { TwoStep } from "../two-step";

type Kind = (typeof KINDS)[number];
type Found = {
  session_id: string; code: string; name: string; population: string; level: string | null; percent: number | null; used: boolean;
  route: { m: number; distance: number; sem: number; confidence: "HIGH" | "MEDIUM" | "LOW" } | null;
  lower: { critical: boolean; v12_blocked: string | null; v12_level: string | null; reasons: Reason[]; levels: { level: string; threshold: number; above: boolean }[] } | null;
};
type Row = { id: string; code: string; name: string; session_id: string; from_level: string | null; to_level: string; reason: string; evidence: string; status: "PROPOSED" | "APPROVED" | "REJECTED" | "WITHDRAWN"; mine: boolean; by: string; at: string; decided_by: string | null; decided_at: string | null; framework: { name: string; level: string } | null };

export default async function LevelReviews({ searchParams }: { searchParams: Promise<{ loai?: string; q?: string }> }) {
  const user = await requireRole(RULE_VIEW);
  const sp = await searchParams;
  const kind: Kind = KINDS.includes(sp.loai as Kind) ? (sp.loai as Kind) : "LOWER_LEVEL";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_level_reviews_page", { p_kind: kind, p_query: q || null });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { rows, found, mappings } = data as { rows: Row[]; found: Found[] | null; mappings: { id: string; label: string; level: string }[] | null };
  const may = hasAnyRole(user, ["EXAM_BOARD", "CHIEF_RATER", "PSYCHOMETRIC_LEAD"]), board = hasAnyRole(user, ["EXAM_BOARD"]);
  /** Levels that may be asked for: lower ones only, or for routing any other up to one above. */
  const choices = (x: Found) => LEVELS.filter((l) => (kind === "LOWER_LEVEL" ? l < (x.level ?? "") : l !== x.level && Number(l[1]) <= Number(x.level?.[1] ?? 0) + 1)).reverse();
  return (
    <div className="space-y-5 text-sm">
      <h1 className="text-2xl font-bold">{t("lv.nav.review")}</h1>
      <nav className="flex flex-wrap gap-2">{KINDS.map((k) => <Link key={k} href={`/quan-tri/xet-bac?loai=${k}`} aria-current={k === kind ? "page" : undefined} className={`rounded-lg border px-3 py-1.5 ${k === kind ? "border-[var(--brand)] bg-white font-semibold text-[var(--brand)]" : "border-slate-200 text-slate-600"}`}>{t(`lv.k.${k}`)}</Link>)}</nav>
      <p className="text-slate-600">{t(`lv.kLead.${kind}`)}</p>
      {may && (
        <section className="card space-y-3">
          <form className="flex gap-2"><input type="hidden" name="loai" value={kind} /><input name="q" type="search" minLength={3} defaultValue={q} className="input" aria-label={t("lv.find")} placeholder={t("lv.find")} /><button className="btn-ghost shrink-0">{t("lv.findBtn")}</button></form>
          {found && !found.length && <p className="text-slate-500">{t("wk.none")}</p>}
          {kind === "CROSS_FRAMEWORK" && !mappings?.length && <p className="text-amber-700">{t("lv.noMapping")} <Link className="underline" href="/quan-tri/khung/khung-ngoai">{t("wk.open")}</Link></p>}
          {found?.map((x) => {
            const fits = kind === "CROSS_FRAMEWORK" ? (mappings ?? []).filter((m) => m.level <= (x.level ?? "")) : [];
            const blocked = x.used || x.lower?.critical || (kind === "CROSS_FRAMEWORK" && !fits.length);
            return (
              <article key={x.session_id} className="space-y-2 border-t border-slate-100 pt-3">
                <p><b>{x.name}</b> · {x.code} · {x.population} · {x.level ?? "—"}{x.percent != null && ` · ${x.percent}%`} {kind !== "ROUTING" && <Link className="text-[var(--brand)] underline" href={`/quan-tri/ket-luan/${x.session_id}`}>{t("lv.traceOpen")}</Link>}</p>
                {x.route && <p>{t("lv.route", { l: x.level ?? t("lv.none"), m: x.route.m, d: x.route.distance, s: x.route.sem, c: t(`lv.conf.${x.route.confidence}`) })}</p>}
                {x.used && <p className="text-amber-700">{t("lv.used")}</p>}
                {x.lower && <><ul>{x.lower.levels.map((l) => <li key={l.level}>{t(l.above ? "lv.above" : "lv.below", { l: l.level, p: l.threshold })}</li>)}</ul>
                  <p>{t("lv.v12Award", { l: x.lower.v12_level ?? t("lv.none") })}</p>{x.lower.v12_blocked && <><p>{t("lv.v12Block", { l: x.lower.v12_blocked })}</p><Reasons rows={x.lower.reasons} /></>}
                  {x.lower.critical && <p className="text-red-700">{t("wk.e.CRITICAL_FAILURE")}</p>}</>}
                {!blocked && (
                  <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("lv.propose")}</summary>
                    <ActionForm action={ops.bind(null, "levelPropose")} submit={t("lv.propose")} className="mt-2 space-y-3">
                      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="session" value={x.session_id} />
                      {kind === "CROSS_FRAMEWORK"
                        ? <label className="block">{t("lv.mapping")}<select name="mapping" className="input mt-1">{fits.map((m) => <option key={m.id} value={m.id}>{m.level} = {m.label}</option>)}</select></label>
                        : <label className="block">{t("lv.toLevel")}<select name="to" className="input mt-1 max-w-40">{choices(x).map((l) => <option key={l}>{l}</option>)}</select></label>}
                      <label className="block">{t("lv.reason")}<textarea name="reason" required minLength={10} maxLength={4000} className="input mt-1 min-h-20" /></label>
                      <label className="block">{t("lv.evidence")}<textarea name="evidence" required minLength={30} maxLength={8000} className="input mt-1 min-h-24" /></label>
                    </ActionForm>
                  </details>
                )}
              </article>
            );
          })}
        </section>
      )}
      <section className="card space-y-3">
        {!rows.length && <p className="text-slate-500">{t("wk.none")}</p>}
        {rows.map((r) => (
          <article key={r.id} className="space-y-1 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
            <p><span className="badge">{t(`lv.status.${r.status}`)}</span> <b>{r.name}</b> · {r.code} · {r.framework ? `${r.to_level} = ${r.framework.name} · ${r.framework.level}` : t("lv.from", { a: r.from_level ?? t("lv.none"), b: r.to_level })}</p>
            <p className="whitespace-pre-line">{r.reason}</p><p className="whitespace-pre-line text-slate-600">{r.evidence}</p>
            <p className="text-xs text-slate-500">{t("wk.by", { name: r.by, at: vnTime(locale, r.at) })}{r.decided_by && ` · ${t("wk.by", { name: r.decided_by, at: vnTime(locale, r.decided_at) })}`}</p>
            {r.status === "PROPOSED" && (r.mine || board) && <TwoStep id={r.id} mine={r.mine} action={ops.bind(null, "levelDecide")} />}
          </article>
        ))}
      </section>
    </div>
  );
}
