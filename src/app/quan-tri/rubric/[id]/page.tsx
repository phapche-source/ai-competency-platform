import Link from "next/link";
import { notFound } from "next/navigation";
import { hasAnyRole, requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { Criterion } from "@/lib/ops/shared";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { LevelPicks } from "../../level-picks";
import { Modal } from "../../modal";
import { ops } from "../../ops";

type Sample = { id: string; title: string; body: string; levels: Record<string, string>; commentary: string; status: string; mine: boolean; by: string; approved_by: string | null };
type Rubric = { id: string; code: string; title: string; domain: string; population: string | null; level: string | null; used: boolean; criteria: Criterion[]; common_errors: string | null; tasks: { id: string; code: string; status: string }[]; samples: Sample[] };

export default async function RubricPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "SME_REVIEWER", "EXAM_BOARD", "FAIRNESS_REVIEWER"]);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_rubrics", { p_rubric_id: id });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  if (!data) notFound();
  const r = data as Rubric;
  const write = hasAnyRole(user, ["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR"]) && !r.used;
  const draft = hasAnyRole(user, ["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "SME_REVIEWER"]);
  const approve = hasAnyRole(user, ["CHIEF_RATER", "EXAM_BOARD", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER"]);
  const wording = (kind: "LEVEL" | "CRITERION", rowId: string, value: string) => write && (
    <Modal label={t("mr.edit")} title={t("mr.edit")}>
      <ActionForm action={ops.bind(null, "rubricText")} submit={t("wk.save")}>
        <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={rowId} />
        <textarea name="text" required maxLength={4000} defaultValue={value} className="input min-h-28" aria-label={t("mr.edit")} />
      </ActionForm>
    </Modal>
  );
  return (
    <div className="space-y-5 text-sm">
      <Link href="/quan-tri/rubric" className="text-[var(--brand)] underline">{t("wk.back")}</Link>
      <div>
        <h1 className="text-2xl font-bold">{r.title}</h1>
        <p className="font-mono text-xs text-slate-500">{r.code} · {r.population} {r.level}</p>
        {r.used && <p className="mt-1 text-amber-800">{t("mr.inUse")}</p>}
      </div>
      <section className="card space-y-4">
        <h2 className="text-base font-semibold">{t("mr.crit")}</h2>
        {r.criteria.map((c) => (
          <div key={c.code} className="space-y-1 border-t border-slate-100 pt-3">
            <p className="font-medium">{c.code} · {c.title} <span className="font-normal text-slate-500">({t("mr.weight", { n: c.weight })})</span>{c.is_critical && <span className="badge ml-1 !bg-red-100 !text-red-800">{c.critical_below_level ? t("mr.critBelow", { l: c.critical_below_level }) : t("adm.rtCritical")}</span>} {wording("CRITERION", c.criterion_id, c.title)}</p>
            <ul className="space-y-1 pl-4">{c.levels.map((l) => <li key={l.id}><b>{l.level_code} ({l.score})</b> {l.descriptor} {wording("LEVEL", l.id, l.descriptor)}</li>)}</ul>
          </div>
        ))}
      </section>
      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("mr.errors")}</h2>
        {draft ? (
          <ActionForm action={ops.bind(null, "rubricErrors")} submit={t("wk.save")} ghost>
            <input type="hidden" name="id" value={r.id} />
            <textarea name="text" maxLength={8000} defaultValue={r.common_errors ?? ""} className="input min-h-28" placeholder={t("mr.errorsHint")} aria-label={t("mr.errorsHint")} />
          </ActionForm>
        ) : <p className="whitespace-pre-line">{r.common_errors ?? "—"}</p>}
      </section>
      <section className="card space-y-4">
        <h2 className="text-base font-semibold">{t("mr.samples")}</h2>
        {!r.samples.length && <p className="text-slate-500">{t("wk.none")}</p>}
        {r.samples.map((s) => (
          <article key={s.id} className="space-y-2 border-t border-slate-100 pt-3">
            <p className="font-medium">{s.title} <span className="badge ml-1">{t(`mr.st.${s.status}` as MessageKey)}</span></p>
            <p className="text-xs text-slate-500">{t("mr.byWho", { a: s.by })}{s.approved_by ? `, ${t("mr.okWho", { b: s.approved_by })}` : ""}</p>
            <details><summary className="cursor-pointer">{t("wk.details")}</summary>
              <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3">{s.body}</pre>
              <p className="mt-2">{Object.entries(s.levels).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>
              <p className="whitespace-pre-line text-slate-600">{s.commentary}</p>
            </details>
            {approve && s.status !== "RETIRED" && (
              <div className="flex flex-wrap gap-2">
                {s.status === "DRAFT" && (s.mine ? <p className="text-slate-500">{t("mr.ownSample")}</p>
                  : <ActionForm action={ops.bind(null, "sampleReview")} submit={t("mr.approve")}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="status" value="APPROVED" /></ActionForm>)}
                <ActionForm action={ops.bind(null, "sampleReview")} submit={t("mr.retire")} ghost><input type="hidden" name="id" value={s.id} /><input type="hidden" name="status" value="RETIRED" /></ActionForm>
              </div>
            )}
          </article>
        ))}
        {draft && r.criteria.length > 0 && (
          <details className="border-t border-slate-100 pt-3"><summary className="cursor-pointer font-medium text-[var(--brand)]">{t("mr.addSample")}</summary>
            <ActionForm action={ops.bind(null, "sampleSave")} submit={t("wk.save")} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={r.id} />
              <label className="block">{t("mr.sTitle")}<input name="title" required maxLength={200} className="input mt-1" /></label>
              <label className="block">{t("mr.sBody")}<textarea name="body" required minLength={20} maxLength={60000} className="input mt-1 min-h-40" /></label>
              <fieldset><legend className="font-medium">{t("mr.sLevels")}</legend><LevelPicks criteria={r.criteria} pick="—" /></fieldset>
              <label className="block">{t("mr.sWhy")}<textarea name="commentary" maxLength={8000} className="input mt-1 min-h-24" /></label>
            </ActionForm>
          </details>
        )}
      </section>
    </div>
  );
}
