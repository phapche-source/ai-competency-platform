import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import { DB_LOCALE, type Locale } from "@/i18n/config";

/** Approved translation of one exam item; options follow the session's presented order. */
export type ItemTranslation = { stem?: string; exhibit?: string; options?: (string | null)[] };
export type TaskTranslation = { title?: string; scenario?: string; expected_outputs?: string; prohibited_actions?: string };
export type SessionTranslations = { items: Record<string, ItemTranslation>; tasks: Record<string, TaskTranslation> };

const EMPTY: SessionTranslations = { items: {}, tasks: {} };

/**
 * Approved translations of the items/tasks in the caller's own session (DB app_16).
 * Vietnamese and English are in the items themselves, so nothing is fetched for them.
 * Never throws: without translations the exam simply shows English.
 */
export async function sessionTranslations(sessionId: string, locale: Locale): Promise<SessionTranslations> {
  if (locale === "vi" || locale === "en") return EMPTY;
  try {
    const supabase = await createUserClient();
    const { data, error } = await supabase.rpc("app_session_translations", { p_session_id: sessionId, p_locale: DB_LOCALE[locale] });
    if (error || !data) return EMPTY;
    const d = data as Partial<SessionTranslations>;
    return { items: d.items ?? {}, tasks: d.tasks ?? {} };
  } catch {
    return EMPTY;
  }
}

type Bilingual = { vi?: string; en?: string; exhibit_vi?: string; exhibit_en?: string } | string;
type OverlayItem = { item_id: string; stem: Bilingual; options: { key: string; text: unknown }[] | null };
type OverlayTask = { task_code?: string | null; title_en: string; scenario_en: string | null; expected_outputs: string | null; prohibited_actions: string | null };

function withEn(v: unknown, text: string | undefined | null, field: "en" | "exhibit_en" = "en"): unknown {
  if (!text) return v;
  if (v && typeof v === "object") return { ...(v as object), [field]: text };
  return field === "en" ? { en: text } : v;
}

/**
 * Lay approved translations over the English text of a practical session, in place.
 * The practical page shows English for every language other than Vietnamese, so the
 * candidate's language simply replaces it; untranslated parts stay in English.
 */
export function overlayPractical(
  s: { mcq?: OverlayItem[] | null; task?: OverlayTask | null; tasks?: { task: OverlayTask | null }[] | null },
  tr: SessionTranslations,
) {
  for (const it of s.mcq ?? []) {
    const x = tr.items[it.item_id];
    if (!x) continue;
    it.stem = withEn(withEn(it.stem, x.stem), x.exhibit, "exhibit_en") as Bilingual;
    if (it.options && x.options) it.options = it.options.map((o, i) => ({ ...o, text: withEn(o.text, x.options?.[i]) }));
  }
  const fix = (t: OverlayTask | null | undefined) => {
    const x = t?.task_code ? tr.tasks[t.task_code] : undefined;
    if (!t || !x) return;
    if (x.title) t.title_en = x.title;
    if (x.scenario) t.scenario_en = x.scenario;
    if (x.expected_outputs) t.expected_outputs = x.expected_outputs;
    if (x.prohibited_actions) t.prohibited_actions = x.prohibited_actions;
  };
  fix(s.task);
  for (const slot of s.tasks ?? []) fix(slot.task);
}
