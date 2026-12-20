import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import { DB_LOCALE, LOCALES, type Locale } from "@/i18n/config";

/** Roles allowed to write translation_records (RLS policy tr_write). */
export const TRANSLATORS = ["PRODUCT_OWNER", "TECH_LEAD", "PSYCHOMETRIC_LEAD"];
export const ADDED_LOCALES = LOCALES.filter((l) => l !== "vi" && l !== "en") as Exclude<Locale, "vi" | "en">[];

export type TrStatus = "MISSING" | "MACHINE_TRANSLATED" | "HUMAN_REVIEWED" | "APPROVED";
export type TrRow = { entity_code: string; field_name: string; content: string | null; content_jsonb: unknown; translation_status: string };

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** English source of an item (Vietnamese when an item has no English). Options keyed by their original key. */
export function itemSource(it: { stem: unknown; options: unknown }): { stem: string; exhibit: string; options: Record<string, string> } {
  const s = (it.stem && typeof it.stem === "object" ? it.stem : { en: it.stem }) as Raw;
  const options: Record<string, string> = {};
  for (const o of Array.isArray(it.options) ? (it.options as Raw[]) : []) {
    const key = str(o.key);
    if (!key) continue;
    const t = o.text;
    const text = typeof t === "string" ? t : t && typeof t === "object" ? str((t as Raw).en) || str((t as Raw).vi) : str(o.textEn) || str(o.textVi);
    if (text) options[key] = text;
  }
  return { stem: str(s.en) || str(s.vi), exhibit: str(s.exhibit_en) || str(s.exhibit_vi), options };
}

export type TaskSourceRow = { id: string; task_code: string; title_en: string | null; title_vi: string | null; scenario_en: string | null; scenario_vi: string | null; expected_outputs: string | null; prohibited_actions: string | null };
export const TASK_FIELDS = ["title", "scenario", "expected_outputs", "prohibited_actions"] as const;
export function taskSource(t: TaskSourceRow): Record<(typeof TASK_FIELDS)[number], string> {
  return {
    title: t.title_en || t.title_vi || "",
    scenario: t.scenario_en || t.scenario_vi || "",
    expected_outputs: t.expected_outputs || "",
    prohibited_actions: t.prohibited_actions || "",
  };
}

/** Status of one entity = its weakest field (stem for items, title for tasks drives the badge). */
export function statusOf(rows: TrRow[]): TrStatus {
  if (!rows.length) return "MISSING";
  if (rows.every((r) => r.translation_status === "APPROVED")) return "APPROVED";
  if (rows.some((r) => r.translation_status === "HUMAN_REVIEWED")) return "HUMAN_REVIEWED";
  return "MACHINE_TRANSLATED";
}

/** Translation rows (version 1) for the given entities in one language, grouped by entity_code. */
export async function loadTranslations(entityType: "item" | "task", codes: string[], locale: Locale): Promise<Map<string, TrRow[]>> {
  const map = new Map<string, TrRow[]>();
  if (!codes.length) return map;
  const db = await createUserClient();
  for (let i = 0; i < codes.length; i += 200) {
    const { data, error } = await db.from("translation_records")
      .select("entity_code, field_name, content, content_jsonb, translation_status")
      .eq("entity_type", entityType).eq("locale_code", DB_LOCALE[locale]).eq("version", 1)
      .in("entity_code", codes.slice(i, i + 200));
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as TrRow[]) map.set(r.entity_code, [...(map.get(r.entity_code) ?? []), r]);
  }
  return map;
}

export type UpsertRow = {
  entity_type: "ui_string" | "item" | "task"; entity_code: string; field_name: string;
  content?: string | null; content_jsonb?: unknown; status: Exclude<TrStatus, "MISSING">;
  translator?: string | null; reviewer?: string | null;
};

/** Write translations (always version 1; a re-translation or edit overwrites it). */
export async function upsertTranslations(locale: Locale, rows: UpsertRow[]): Promise<void> {
  if (!rows.length) return;
  const db = await createUserClient();
  const now = new Date().toISOString();
  const payload = rows.map((r) => ({
    entity_type: r.entity_type, entity_code: r.entity_code, field_name: r.field_name, locale_code: DB_LOCALE[locale],
    content: r.content ?? null, content_jsonb: r.content_jsonb ?? null,
    source_language: "en-US",
    source_type: r.status === "APPROVED" && r.reviewer ? "AIVAC_LOCALIZATION" : "MACHINE_TRANSLATION",
    translation_status: r.status,
    linguistic_equivalence_approved: r.status === "APPROVED",
    equivalence_status: r.entity_type === "ui_string" ? "NOT_APPLICABLE" : r.status === "APPROVED" ? "APPROVED" : "PENDING",
    ...(r.translator !== undefined ? { translator: r.translator } : {}),
    ...(r.reviewer !== undefined ? { reviewer: r.reviewer, approver: r.status === "APPROVED" ? r.reviewer : null } : {}),
    version: 1, updated_at: now,
  }));
  for (let i = 0; i < payload.length; i += 500) {
    const { error } = await db.from("translation_records")
      .upsert(payload.slice(i, i + 500), { onConflict: "entity_type,entity_code,field_name,locale_code,version" });
    if (error) throw new Error(error.message);
  }
}

/** Count rows of one type/field/locale, optionally by status. */
export async function countTr(entityType: string, field: string, locale: Locale, status?: string): Promise<number> {
  const db = await createUserClient();
  let q = db.from("translation_records").select("id", { count: "exact", head: true })
    .eq("entity_type", entityType).eq("field_name", field).eq("locale_code", DB_LOCALE[locale]);
  if (status) q = q.eq("translation_status", status);
  const { count, error } = await q;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Which UI keys already have a translation in this language. */
export async function uiKeysDone(locale: Locale): Promise<Set<string>> {
  const db = await createUserClient();
  const { data, error } = await db.from("translation_records").select("entity_code")
    .eq("entity_type", "ui_string").eq("field_name", "text").eq("locale_code", DB_LOCALE[locale]).limit(5000);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((r: { entity_code: string }) => r.entity_code));
}
