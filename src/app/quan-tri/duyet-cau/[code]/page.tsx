import Link from "next/link";
import { notFound } from "next/navigation";
import { BANK_EDITORS, getSessionUser, hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { CHECKLIST, recommendedNext, STAGE_REVIEW } from "@/lib/review/stages";
import { getT } from "@/i18n/server";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { ReviewForm } from "./review-form";

type L = { en?: string; vi?: string } | string | null | undefined;
const tx = (x: L, lang: "vi" | "en") => (!x ? "" : typeof x === "string" ? x : (x[lang] ?? ""));

export default async function ReviewItem({ params }: { params: Promise<{ code: string }> }) {
  await requireRole(STAFF_ROLES);
  const code = decodeURIComponent((await params).code);
  const supabase = await createUserClient();
  const { t, locale } = await getT();
  const stageName = (s: string) => { const k = `adm.stage.${s}` as MessageKey; const v = t(k); return v === k ? s : v; };
  const user = await getSessionUser();
  const { data: item } = await supabase.from("items")
    .select("id,item_code,status,version,revision,population_framework_code,domain_code,competency_code,target_level,difficulty_class,item_kind,item_type,stem,options,answer_key,rationale,source_type,source_language,author_id,authored_by,cognitive_demand")
    .eq("item_code", code).maybeSingle();
  if (!item) notFound();

  const [{ data: rules }, { data: evidence }, { data: comments }] = await Promise.all([
    supabase.from("lifecycle_transition_rules").select("to_state,required_role,required_prior_reviews,self_approval_allowed").eq("object_type", "item").eq("from_state", item.status).eq("is_active", true),
    supabase.rpc("vthrive_item_review_evidence", { p_item_code: code }),
    supabase.rpc("vthrive_item_review_comments", { p_item_code: code }),
  ]);

  const isAuthor = user?.id === item.author_id || user?.id === item.authored_by;
  const roles = new Set(user?.roles ?? []);
  const targets = (rules ?? []).map((r) => ({
    to: r.to_state as string,
    label: stageName(r.to_state),
    role: r.required_role as string,
    allowed: roles.has(r.required_role) && (r.self_approval_allowed || !isAuthor),
  }));
  const reviewType = STAGE_REVIEW[item.status] ?? null;
  const key = item.answer_key as { correct?: string | string[]; accepted?: string[] } | null;
  const correct = new Set([key?.correct ?? []].flat());
  const options = (item.options as { key: string; text: L }[] | null) ?? [];
  const stem = item.stem as { en?: string; vi?: string; exhibit_en?: string; exhibit_vi?: string } | null;
  const rationale = item.rationale as L;

  return (
    <div className="space-y-5">
      <Link href={`/quan-tri/duyet-cau?s=${item.status}`} className="text-sm text-[var(--brand)] underline">{t("adm.rvBack", { stage: stageName(item.status) })}</Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold">{item.item_code}</h1>
        <span className="badge">{stageName(item.status)}</span>
        <span className="badge">v{item.version}.{item.revision}</span>
        {item.source_type === "AI_ASSISTED_AUTHORING" && <span className="badge !bg-violet-100 !text-violet-800">{t("adm.rvAi")}</span>}
        {hasAnyRole(user, BANK_EDITORS) && <Link className="btn-ghost ml-auto !px-3 !py-1 text-sm" href={`/quan-tri/duyet-cau/${encodeURIComponent(item.item_code)}/sua`}>{t("ops.itEdit")}</Link>}
        {isAuthor && <span className="badge !bg-amber-100 !text-amber-800">{t("adm.rvYouAuthor")}</span>}
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-slate-600">
        <span>{t("adm.population")} {item.population_framework_code ?? "—"}</span><span>{t("adm.domain")} {item.domain_code ?? "—"}</span>
        <span>{t("adm.competency")} {item.competency_code ?? "—"}</span><span>{t("adm.level")} {item.target_level ? `L${item.target_level}` : "—"}</span>
        <span>{t("adm.difficulty")} {item.difficulty_class ?? "—"}</span><span>{item.item_kind ?? item.item_type}</span>
        {item.cognitive_demand && <span>{t("adm.rvCognitive", { x: item.cognitive_demand })}</span>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {(["vi", "en"] as const).map((lang) => (
          <article key={lang} className="card space-y-3">
            <p className="text-xs font-semibold uppercase text-slate-400">{lang === "vi" ? t("adm.rvVi") : t("adm.rvEn")}</p>
            <p className="whitespace-pre-line">{tx(stem, lang) || <i className="text-slate-400">{t("adm.rvMissing")}</i>}</p>
            {stem?.[`exhibit_${lang}`] && <pre className="whitespace-pre-wrap rounded bg-slate-50 p-2 text-sm">{stem[`exhibit_${lang}`]}</pre>}
            <ul className="space-y-1 text-sm">
              {options.map((o) => (
                <li key={o.key} className={`rounded border px-3 py-2 ${correct.has(o.key) ? "border-emerald-400 bg-emerald-50" : "border-slate-200"}`}>
                  <b>{o.key}.</b> {tx(o.text, lang)} {correct.has(o.key) && <span className="text-xs text-emerald-700">{t("adm.rvKey")}</span>}
                </li>
              ))}
            </ul>
            {key?.accepted?.length ? <p className="text-sm">{t("adm.rvAccepted", { list: key.accepted.join(" · ") })}</p> : null}
            {tx(rationale, lang) && <p className="text-sm text-slate-600"><b>{t("adm.rvRationale")}</b> {tx(rationale, lang)}</p>}
          </article>
        ))}
      </div>

      <ReviewForm
        code={item.item_code} version={item.version} revision={item.revision} status={item.status}
        reviewType={reviewType} checks={(CHECKLIST[item.status] ?? []).map((c) => ({ key: c.key, label: t(`adm.check.${c.label}` as MessageKey) }))}
        targets={targets} recommended={recommendedNext(item.status)}
      />

      <section className="card">
        <h2 className="mb-2 font-semibold">{t("adm.rvHistory")}</h2>
        {!(evidence as unknown[] | null)?.length ? <p className="text-sm text-slate-500">{t("adm.rvNoHistory")}</p> : (
          <table className="tbl">
            <thead><tr><th>{t("adm.rvStep")}</th><th>{t("adm.rvReviewer")}</th><th>{t("adm.rvDecision")}</th><th>{t("adm.rvVersion")}</th><th>{t("adm.rvNote")}</th><th>{t("adm.rvTime")}</th></tr></thead>
            <tbody>
              {(evidence as { review_id: string; review_type: string; reviewer_name: string | null; decision: string; entity_version: number; reviewed_revision: number; is_stale: boolean; comments: string | null; review_date: string }[]).map((e) => (
                <tr key={e.review_id}>
                  <td>{stageName(e.review_type)}</td><td>{e.reviewer_name ?? "—"}</td>
                  <td>{e.decision}{e.is_stale && <span className="ml-1 badge !bg-amber-100">{t("adm.rvStale")}</span>}</td>
                  <td>v{e.entity_version}.{e.reviewed_revision}</td><td>{e.comments}</td>
                  <td className="whitespace-nowrap">{new Date(e.review_date).toLocaleString(dateLocale(locale))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {(comments as unknown[] | null)?.length ? <p className="mt-2 text-xs text-slate-500">{t("adm.rvComments", { n: (comments as unknown[]).length })}</p> : null}
      </section>
    </div>
  );
}
