"use server";
import ExcelJS from "exceljs";
import { revalidatePath } from "next/cache";
import { callRpc, orNull, payload, readRpc, text } from "@/lib/admin-rpc";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

const PATH = "/quan-tri/khung";
const int = (f: FormData, k: string) => (text(f, k) ? Number(text(f, k)) : null);

export const saveCatalog = async (f: FormData) => callRpc("app_fw_catalog_save", { p_kind: text(f, "kind"), p_code: text(f, "code"), p: payload(f) }, PATH);
export const saveOutcome = async (f: FormData) => callRpc("app_outcome_save", { p: payload(f) }, PATH);

export async function stepOutcomes(f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  const ids = f.getAll("ids").map(String);
  if (!ids.length) return { error: t("acad.pickFirst") };
  const r = await readRpc<{ done: number; failed: { code: string; error: string }[] }>("app_outcome_step", { p_ids: ids, p_to: text(f, "to"), p_note: orNull(f, "note") });
  if (r.error !== undefined) return { error: r.error };
  revalidatePath(PATH, "layout");
  const bad = r.data.failed.slice(0, 3).map((x) => `${x.code}: ${rpcError(t, { message: x.error })}`).join(" ");
  return r.data.failed.length ? { error: `${t("acad.partDone", { n: r.data.done, m: r.data.failed.length })} ${bad}` } : { ok: t("acad.allDone", { n: r.data.done }) };
}
export const stepLevel = async (f: FormData) => callRpc("app_level_review", { p_outcome: text(f, "id"), p_step: text(f, "step"), p_level: int(f, "level"), p_note: orNull(f, "note") }, PATH);

export const createClaim = async (f: FormData) => callRpc("app_claim_create", { p: { ...payload(f), target_level: int(f, "target_level") } }, PATH);
export const saveEvidence = async (f: FormData) => callRpc("vthrive_claim_evidence_upsert", { p_claim_id: text(f, "claim_id"), p_family_code: text(f, "family"), p_payload: { ...payload(f), minimum_count: int(f, "minimum_count"), is_mandatory: f.has("is_mandatory"), verification_required: f.has("verification_required") } }, PATH);
export const stepClaim = async (f: FormData) => callRpc("vthrive_claim_govern_transition", { p_claim_id: text(f, "id"), p_to_status: text(f, "to"), p_reason: orNull(f, "note") }, PATH);

export const resolveGap = async (f: FormData) => callRpc("app_gap_resolve", { p_gap: text(f, "id"), p_status: text(f, "status"), p_note: text(f, "note") }, PATH);
export const createVersion = async (f: FormData) => callRpc("app_fw_version_create", { p_f: text(f, "f"), p_type: text(f, "type"), p_summary: text(f, "summary") }, PATH);
export const stepVersion = async (f: FormData) => callRpc("app_fw_version_step", { p_id: text(f, "id"), p_to: text(f, "to"), p_note: orNull(f, "note") }, PATH);
export const saveChange = async (f: FormData) => callRpc("app_change_save", { p: payload(f) }, PATH);
export const stepChange = async (f: FormData) => callRpc("app_change_step", { p_id: text(f, "id"), p_to: text(f, "to"), p_note: orNull(f, "note") }, PATH);
export const saveReview = async (f: FormData) => callRpc("app_review_save", { p: { ...payload(f), active: f.has("active") } }, PATH);
export const doneReview = async (f: FormData) => callRpc("app_review_done", { p_id: text(f, "id"), p_result: text(f, "result"), p_note: text(f, "note") }, PATH);

export const saveExternal = async (f: FormData) => callRpc("app_ext_framework_save", { p: payload(f) }, PATH);
export const verifyExternal = async (f: FormData) => callRpc("app_ext_framework_verify", { p_id: text(f, "id"), p_note: text(f, "note") }, PATH);
export const saveRequirement = async (f: FormData) => callRpc("aivac_crosswalk_requirement_upsert", { p_payload: payload(f) }, PATH);
export const verifyRequirement = async (f: FormData) => callRpc("aivac_crosswalk_requirement_verify", { p_requirement_id: text(f, "id"), p_note: text(f, "note") }, PATH);
export const saveMapping = async (f: FormData) => callRpc("aivac_crosswalk_mapping_save", { p_payload: payload(f) }, PATH);
export const reviewMapping = async (f: FormData) => callRpc("aivac_crosswalk_mapping_review", { p_mapping_id: text(f, "id"), p_decision: text(f, "to"), p_note: orNull(f, "note") }, PATH);
export const saveTerm = async (f: FormData) => callRpc("app_glossary_save", { p: payload(f) }, PATH);
export const approveTerms = async (f: FormData) => callRpc("app_glossary_approve", { p_ids: f.getAll("ids").map(String) }, PATH);

const COLUMNS = ["strand_code", "strand_name_vi", "topic_code", "topic_name_vi", "level_label", "requirement_code", "requirement_text", "source_locator", "grade"] as const;
export type ImportCheck = { error?: string; ok?: string; total?: number; valid?: number; rows?: { row_number: number; requirement_code: string; requirement_text: string; valid: boolean; errors: string[] }[] };

/** Reads an Excel file (first sheet, first row = headings) of learning requirements; writes only when `commit` is set. */
export async function importRequirements(f: FormData): Promise<ImportCheck> {
  const { t } = await getT();
  const file = f.get("file");
  if (!(file instanceof File) || !file.size) return { error: t("acad.ext.needFile") };
  if (file.size > 5_000_000) return { error: t("acad.ext.tooBig") };
  const book = new ExcelJS.Workbook();
  try { await book.xlsx.load(await file.arrayBuffer()); } catch { return { error: t("acad.ext.badFile") }; }
  const rows: Record<string, string>[] = [];
  book.worksheets[0]?.eachRow((row, n) => {
    if (n === 1) return;
    const r = Object.fromEntries(COLUMNS.map((c, i) => [c, row.getCell(i + 1).text.trim()]));
    if (Object.values(r).some(Boolean)) rows.push(r);
  });
  if (!rows.length || rows.length > 2000) return { error: t("acad.ext.badFile") };
  const supabase = await createUserClient();
  const commit = text(f, "commit") === "1";
  const { data, error } = commit
    ? await supabase.rpc("aivac_crosswalk_import_commit", { p_framework_code: text(f, "framework_code"), p_file_name: file.name, p_rows: rows })
    : await supabase.rpc("aivac_crosswalk_import_preview", { p_framework_code: text(f, "framework_code"), p_rows: rows });
  if (error) return { error: rpcError(t, error) };
  if (commit) {
    revalidatePath(PATH, "layout");
    return { ok: t("acad.ext.imported" as MessageKey, { n: data.imported_rows, m: data.invalid_rows }) };
  }
  return { total: data.total_rows, valid: data.valid_rows, rows: data.rows };
}
