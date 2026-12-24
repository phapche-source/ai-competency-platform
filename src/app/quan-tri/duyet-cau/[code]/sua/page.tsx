import Link from "next/link";
import { notFound } from "next/navigation";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { BANK_EDITORS, requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { ItemEditor } from "./item-editor";
import { LIVE_STATES, type EditableItem } from "./shared";

type L = { en?: string; vi?: string } | string | null | undefined;
const both = (x: L) => (!x ? { vi: "", en: "" } : typeof x === "string" ? { vi: x, en: "" } : { vi: x.vi ?? "", en: x.en ?? "" });

export default async function EditItem({ params }: { params: Promise<{ code: string }> }) {
  await requireRole(BANK_EDITORS);
  const code = decodeURIComponent((await params).code);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data: item } = await supabase.from("items")
    .select("item_code,item_type,status,version,revision,stem,options,answer_key,rationale,difficulty_class,cognitive_demand,source_license,ai_assistance_policy_code")
    .eq("item_code", code).maybeSingle();
  if (!item) notFound();
  const [{ data: policies }, { data: evidence }] = await Promise.all([
    supabase.from("vthrive_ai_assistance_policies").select("policy_code,restriction_detail").order("policy_code"),
    supabase.rpc("vthrive_item_review_evidence", { p_item_code: code }),
  ]);
  const note = ((evidence as { decision: string; comments: string | null }[] | null) ?? []).find((e) => e.decision === "REQUIRE_CHANGES" && e.comments)?.comments;
  const options = (item.options as { key: string; text?: L; textVi?: string; textEn?: string; rationale?: L }[] | null) ?? [];
  const value: EditableItem = {
    code: item.item_code, revision: item.revision ?? 1, stem: both(item.stem as L),
    options: ["A", "B", "C", "D"].map((key) => {
      const o = options.find((x) => x.key === key);
      return { key, text: both(o?.text ?? { vi: o?.textVi, en: o?.textEn }), why: both(o?.rationale).vi };
    }),
    correct: [(item.answer_key as { correct?: string | string[] } | null)?.correct ?? []].flat()[0] ?? "",
    rationale: both(item.rationale as L), difficulty: item.difficulty_class ?? "", cognitive: item.cognitive_demand ?? "",
    license: item.source_license ?? "", policy: item.ai_assistance_policy_code ?? "",
  };
  return (
    <div className="space-y-4">
      <Link href={`/quan-tri/duyet-cau/${encodeURIComponent(code)}`} className="text-sm text-[var(--brand)] underline">{t("ops.itBack")}</Link>
      <h1 className="text-xl font-bold">{t("ops.itTitle")} <span className="font-mono text-base">{item.item_code}</span></h1>
      {note && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t("ops.itReviewNote", { note })}</p>}
      {LIVE_STATES.includes(item.status) && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t("ops.itNewVersion", { s: t(`adm.stage.${item.status}` as MessageKey) })}</p>}
      {item.item_type === "mcq"
        ? <ItemEditor initial={value} policies={(policies ?? []).map((p) => ({ code: p.policy_code, label: p.restriction_detail ?? p.policy_code }))} />
        : <p className="card">{t("ops.itOnlyMcq")}</p>}
    </div>
  );
}
