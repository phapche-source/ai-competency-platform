"use server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { isLocale, LOCALE_ENGLISH, type Locale } from "@/i18n/config";
import { candidateMessages, UI_TAG } from "@/i18n/ui-bundle";
import { lostPlaceholders, translateBatch } from "@/lib/ai/translate";
import {
  ADDED_LOCALES, itemSource, taskSource, TASK_FIELDS, TRANSLATORS, upsertTranslations, type TaskSourceRow, type UpsertRow,
} from "@/lib/translation/store";

type Res = { n?: number; error?: string };

function added(l: string): Locale | null {
  return isLocale(l) && (ADDED_LOCALES as string[]).includes(l) ? l : null;
}
function errText(e: unknown): string {
  const m = String(e instanceof Error ? e.message : e);
  if (m === "NO_KEY") return "NO_KEY";
  if (/row-level security|permission denied/i.test(m)) return "ROLE";
  return m.slice(0, 300);
}

/** Translate a chunk of interface keys and publish them (UI text needs no item-level review). */
export async function translateUiChunkAction(lang: string, keys: string[]): Promise<Res> {
  await requireRole(TRANSLATORS);
  const locale = added(lang);
  if (!locale) return { error: "BAD_LOCALE" };
  const src = candidateMessages();
  const source = Object.fromEntries(keys.slice(0, 150).filter((k) => k in src).map((k) => [k, src[k]]));
  try {
    const { out, model } = await translateBatch("ui", LOCALE_ENGLISH[locale], source);
    const rows: UpsertRow[] = Object.entries(out)
      .filter(([k, v]) => !lostPlaceholders(source[k], v).length)
      .map(([k, v]) => ({ entity_type: "ui_string", entity_code: k, field_name: "text", content: v, status: "APPROVED", translator: `AI:${model}` }));
    await upsertTranslations(locale, rows);
    revalidateTag(UI_TAG(locale));
    return { n: rows.length };
  } catch (e) {
    return { error: errText(e) };
  }
}

/** Machine-translate items (stem, exhibit, options); saved as awaiting approval. */
export async function translateItemsAction(lang: string, ids: string[]): Promise<Res> {
  await requireRole(TRANSLATORS);
  const locale = added(lang);
  if (!locale) return { error: "BAD_LOCALE" };
  const db = await createUserClient();
  const { data, error } = await db.from("items").select("id, stem, options").in("id", ids.slice(0, 10));
  if (error) return { error: error.message };
  const source: Record<string, string> = {};
  for (const it of data ?? []) {
    const s = itemSource(it);
    if (s.stem) source[`${it.id}|stem`] = s.stem;
    if (s.exhibit) source[`${it.id}|exhibit`] = s.exhibit;
    for (const [k, v] of Object.entries(s.options)) source[`${it.id}|opt|${k}`] = v;
  }
  try {
    const { out, model } = await translateBatch("item", LOCALE_ENGLISH[locale], source);
    const rows: UpsertRow[] = [];
    for (const it of data ?? []) {
      const s = itemSource(it);
      const stem = out[`${it.id}|stem`];
      if (!stem) continue;
      rows.push({ entity_type: "item", entity_code: it.id, field_name: "stem", content: stem, status: "MACHINE_TRANSLATED", translator: `AI:${model}`, reviewer: null });
      const ex = out[`${it.id}|exhibit`];
      if (ex) rows.push({ entity_type: "item", entity_code: it.id, field_name: "exhibit", content: ex, status: "MACHINE_TRANSLATED", translator: `AI:${model}`, reviewer: null });
      const opts = Object.fromEntries(Object.keys(s.options).map((k) => [k, out[`${it.id}|opt|${k}`] ?? ""]).filter(([, v]) => v));
      if (Object.keys(opts).length) rows.push({ entity_type: "item", entity_code: it.id, field_name: "options", content_jsonb: opts, status: "MACHINE_TRANSLATED", translator: `AI:${model}`, reviewer: null });
    }
    await upsertTranslations(locale, rows);
    revalidatePath(`/quan-tri/ngon-ngu/${locale}`);
    return { n: rows.filter((r) => r.field_name === "stem").length };
  } catch (e) {
    return { error: errText(e) };
  }
}

/** Machine-translate practical tasks; saved as awaiting approval. */
export async function translateTasksAction(lang: string, codes: string[]): Promise<Res> {
  await requireRole(TRANSLATORS);
  const locale = added(lang);
  if (!locale) return { error: "BAD_LOCALE" };
  const db = await createUserClient();
  const { data, error } = await db.from("practical_tasks")
    .select("id, task_code, title_en, title_vi, scenario_en, scenario_vi, expected_outputs, prohibited_actions")
    .in("task_code", codes.slice(0, 4));
  if (error) return { error: error.message };
  const source: Record<string, string> = {};
  for (const t of (data ?? []) as TaskSourceRow[]) {
    const s = taskSource(t);
    for (const f of TASK_FIELDS) if (s[f]) source[`${t.task_code}|${f}`] = s[f];
  }
  try {
    const { out, model } = await translateBatch("task", LOCALE_ENGLISH[locale], source);
    const rows: UpsertRow[] = [];
    for (const t of (data ?? []) as TaskSourceRow[]) for (const f of TASK_FIELDS) {
      const v = out[`${t.task_code}|${f}`];
      if (v) rows.push({ entity_type: "task", entity_code: t.task_code, field_name: f, content: v, status: "MACHINE_TRANSLATED", translator: `AI:${model}`, reviewer: null });
    }
    await upsertTranslations(locale, rows);
    revalidatePath(`/quan-tri/ngon-ngu/${locale}`);
    return { n: new Set(rows.map((r) => r.entity_code)).size };
  } catch (e) {
    return { error: errText(e) };
  }
}

export type ItemEdit = { stem: string; exhibit: string; options: Record<string, string> };

/** Save a reviewer's edit of one item; approve=true publishes it to candidates. */
export async function saveItemAction(lang: string, id: string, v: ItemEdit, approve: boolean): Promise<Res> {
  const user = await requireRole(TRANSLATORS);
  const locale = added(lang);
  if (!locale || !/^[0-9a-f-]{36}$/i.test(id) || !v.stem.trim()) return { error: "BAD_INPUT" };
  const status = approve ? "APPROVED" : "HUMAN_REVIEWED";
  const who = user.email ?? user.id;
  const rows: UpsertRow[] = [
    { entity_type: "item", entity_code: id, field_name: "stem", content: v.stem.trim(), status, reviewer: approve ? who : null },
  ];
  if (v.exhibit.trim()) rows.push({ entity_type: "item", entity_code: id, field_name: "exhibit", content: v.exhibit.trim(), status, reviewer: approve ? who : null });
  const opts = Object.fromEntries(Object.entries(v.options).map(([k, t]) => [k, t.trim()]).filter(([, t]) => t));
  if (Object.keys(opts).length) rows.push({ entity_type: "item", entity_code: id, field_name: "options", content_jsonb: opts, status, reviewer: approve ? who : null });
  try {
    await upsertTranslations(locale, rows);
    revalidatePath(`/quan-tri/ngon-ngu/${locale}`);
    return { n: 1 };
  } catch (e) {
    return { error: errText(e) };
  }
}

export async function saveTaskAction(lang: string, code: string, v: Record<string, string>, approve: boolean): Promise<Res> {
  const user = await requireRole(TRANSLATORS);
  const locale = added(lang);
  if (!locale || !code) return { error: "BAD_INPUT" };
  const status = approve ? "APPROVED" : "HUMAN_REVIEWED";
  const who = user.email ?? user.id;
  const rows: UpsertRow[] = TASK_FIELDS.filter((f) => v[f]?.trim()).map((f) => ({
    entity_type: "task", entity_code: code, field_name: f, content: v[f].trim(), status, reviewer: approve ? who : null,
  }));
  try {
    await upsertTranslations(locale, rows);
    revalidatePath(`/quan-tri/ngon-ngu/${locale}`);
    return { n: 1 };
  } catch (e) {
    return { error: errText(e) };
  }
}
