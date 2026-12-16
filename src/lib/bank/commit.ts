import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import type { ParsedItem } from "@/lib/import/vthrive-xlsx";

/** practical_level_components.component_type for each sheet kind (DB app_08). */
const COMPONENT: Record<ParsedItem["kind"], string> = {
  THEORY_MCQ: "THEORY_MCQ",
  PRACTICAL_TOOL_MCQ: "TOOL_PRACTICAL_MCQ",
  PRACTICAL_SCENARIO_MCQ: "SCENARIO_MCQ",
  PRACTICAL_OUTPUT_MCQ: "OUTPUT_BASED_MCQ",
  PRACTICAL_FILL_UP: "FIXED_RESPONSE",
};

export type CommitResult = { inserted: number; skippedExisting: string[]; failed: { itemCode: string; message: string }[] };

/** Latest framework version of the track that belongs to a population (F1..F6). */
async function trackFor(db: Awaited<ReturnType<typeof createUserClient>>, population: string) {
  const { data: track, error } = await db.from("tracks").select("id").eq("code", population).single();
  if (error || !track) throw new Error(`Không tìm thấy track cho ${population}`);
  const { data: fv } = await db
    .from("framework_versions").select("id").eq("track_id", track.id)
    .order("created_at", { ascending: false }).limit(1).single();
  if (!fv) throw new Error(`Track ${population} chưa có framework version`);
  return { trackId: track.id as string, frameworkVersionId: fv.id as string };
}

/**
 * Inserts parsed items as DRAFT. Items whose item_code already exists are left untouched
 * (re-importing the same file is safe); editing an existing item goes through review, not import.
 */
export async function commitItems(items: ParsedItem[], population: string, userId: string, fileName: string): Promise<CommitResult> {
  // Runs as the signed-in user: RLS (items_insert_owner / items_insert_author) decides what may be inserted.
  const db = await createUserClient();
  const { trackId, frameworkVersionId } = await trackFor(db, population);

  const codes = items.map((i) => i.itemCode);
  const { data: existing } = await db.from("items").select("item_code").in("item_code", codes);
  const existingSet = new Set((existing ?? []).map((e) => e.item_code as string));
  const fresh = items.filter((i) => !existingSet.has(i.itemCode));


  const rows = fresh.map((i) => ({
    item_code: i.itemCode,
    track_id: trackId,
    framework_version_id: frameworkVersionId,
    population_framework_code: population,
    domain_code: i.domain,
    competency_code: i.competency,
    target_level: i.level,
    difficulty_class: i.difficulty,
    item_type: i.itemType,
    item_kind: COMPONENT[i.kind],
    stage_code: i.kind === "THEORY_MCQ" ? "THEORY" : "PRACTICAL",
    stem: i.exhibit ? { en: i.stem, exhibit_en: i.exhibit } : { en: i.stem },
    options: i.options.map((o) => ({ key: o.key, text: { en: o.text } })),
    answer_key: i.itemType === "fill_blank" ? { correct: i.correct, accepted: i.accepted.length ? i.accepted : i.correct } : { correct: i.correct },
    scoring_method: i.itemType === "fill_blank" ? "hybrid" : "auto",
    usage_scope: "assessment",
    source_type: "EXCEL_IMPORT",
    source_language: "en",
    source_language_status: "UNVERIFIED",
    source_license: "USAII / AIVAC",
    est_time_seconds: 60,
    author_id: userId,
    imported_by: userId,
    note: `Nhập từ ${fileName} · ${i.sheet} dòng ${i.row}`,
  }));

  const failed: CommitResult["failed"] = [];
  let inserted = 0;
  for (let k = 0; k < rows.length; k += 50) {
    const chunk = rows.slice(k, k + 50);
    const { error, count } = await db.from("items").insert(chunk, { count: "exact" });
    if (!error) { inserted += count ?? chunk.length; continue; }
    // Retry one by one so a single bad row does not block the batch.
    for (const row of chunk) {
      const r = await db.from("items").insert(row);
      if (r.error) failed.push({ itemCode: row.item_code, message: r.error.message });
      else inserted++;
    }
  }

  await db.from("audit_events").insert({
    action: "ITEM_BANK_IMPORT",
    resource_type: "items",
    actor_user_id: userId,
    reason: `${population} · ${fileName}: thêm ${inserted}, bỏ qua ${existingSet.size} câu đã có, lỗi ${failed.length}`,
  }).then(() => undefined, () => undefined);

  return { inserted, skippedExisting: [...existingSet], failed };
}
