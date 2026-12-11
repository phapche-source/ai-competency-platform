import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { CHECKLIST, recommendedNext, STAGE_LABEL, STAGE_REVIEW } from "@/lib/review/stages";
import { ReviewForm } from "./review-form";

type L = { en?: string; vi?: string } | string | null | undefined;
const t = (x: L, lang: "vi" | "en") => (!x ? "" : typeof x === "string" ? x : (x[lang] ?? ""));

export default async function ReviewItem({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code);
  const supabase = await createUserClient();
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
    label: STAGE_LABEL[r.to_state] ?? r.to_state,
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
      <Link href={`/quan-tri/duyet-cau?s=${item.status}`} className="text-sm text-[var(--brand)] underline">← Danh sách {STAGE_LABEL[item.status] ?? item.status}</Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold">{item.item_code}</h1>
        <span className="badge">{STAGE_LABEL[item.status] ?? item.status}</span>
        <span className="badge">v{item.version}.{item.revision}</span>
        {item.source_type === "AI_ASSISTED_AUTHORING" && <span className="badge !bg-violet-100 !text-violet-800">AI hỗ trợ soạn</span>}
        {isAuthor && <span className="badge !bg-amber-100 !text-amber-800">Bạn là người soạn</span>}
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-slate-600">
        <span>Khung {item.population_framework_code ?? "—"}</span><span>Miền {item.domain_code ?? "—"}</span>
        <span>Năng lực {item.competency_code ?? "—"}</span><span>Cấp {item.target_level ? `L${item.target_level}` : "—"}</span>
        <span>Độ khó {item.difficulty_class ?? "—"}</span><span>{item.item_kind ?? item.item_type}</span>
        {item.cognitive_demand && <span>Tư duy: {item.cognitive_demand}</span>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {(["vi", "en"] as const).map((lang) => (
          <article key={lang} className="card space-y-3">
            <p className="text-xs font-semibold uppercase text-slate-400">{lang === "vi" ? "Tiếng Việt" : "English (gốc)"}</p>
            <p className="whitespace-pre-line">{t(stem, lang) || <i className="text-slate-400">Chưa có bản {lang === "vi" ? "tiếng Việt" : "tiếng Anh"}</i>}</p>
            {stem?.[`exhibit_${lang}`] && <pre className="whitespace-pre-wrap rounded bg-slate-50 p-2 text-sm">{stem[`exhibit_${lang}`]}</pre>}
            <ul className="space-y-1 text-sm">
              {options.map((o) => (
                <li key={o.key} className={`rounded border px-3 py-2 ${correct.has(o.key) ? "border-emerald-400 bg-emerald-50" : "border-slate-200"}`}>
                  <b>{o.key}.</b> {t(o.text, lang)} {correct.has(o.key) && <span className="text-xs text-emerald-700">(đáp án)</span>}
                </li>
              ))}
            </ul>
            {key?.accepted?.length ? <p className="text-sm">Đáp án chấp nhận: {key.accepted.join(" · ")}</p> : null}
            {t(rationale, lang) && <p className="text-sm text-slate-600"><b>Giải thích:</b> {t(rationale, lang)}</p>}
          </article>
        ))}
      </div>

      <ReviewForm
        code={item.item_code} version={item.version} revision={item.revision} status={item.status}
        reviewType={reviewType} checks={CHECKLIST[item.status] ?? []}
        targets={targets} recommended={recommendedNext(item.status)}
      />

      <section className="card">
        <h2 className="mb-2 font-semibold">Lịch sử duyệt</h2>
        {!(evidence as unknown[] | null)?.length ? <p className="text-sm text-slate-500">Chưa có lượt duyệt nào.</p> : (
          <table className="tbl">
            <thead><tr><th>Bước</th><th>Người duyệt</th><th>Kết luận</th><th>Phiên bản</th><th>Ghi chú</th><th>Thời gian</th></tr></thead>
            <tbody>
              {(evidence as { review_id: string; review_type: string; reviewer_name: string | null; decision: string; entity_version: number; reviewed_revision: number; is_stale: boolean; comments: string | null; review_date: string }[]).map((e) => (
                <tr key={e.review_id}>
                  <td>{STAGE_LABEL[e.review_type] ?? e.review_type}</td><td>{e.reviewer_name ?? "—"}</td>
                  <td>{e.decision}{e.is_stale && <span className="ml-1 badge !bg-amber-100">đã cũ</span>}</td>
                  <td>v{e.entity_version}.{e.reviewed_revision}</td><td>{e.comments}</td>
                  <td className="whitespace-nowrap">{new Date(e.review_date).toLocaleString("vi-VN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {(comments as unknown[] | null)?.length ? <p className="mt-2 text-xs text-slate-500">{(comments as unknown[]).length} góp ý chi tiết</p> : null}
      </section>
    </div>
  );
}
