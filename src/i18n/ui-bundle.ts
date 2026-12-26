import "server-only";
import { unstable_cache } from "next/cache";
import { publicClient } from "@/lib/supabase/public";
import { DB_LOCALE, type Locale } from "./config";
import en from "./messages/en";

/**
 * Interface text for the languages that are not built into the code. Staff translate it
 * with AI under Admin → Languages; it is stored as translation_records (entity_type
 * 'ui_string', entity_code = message key, field 'text') and is public reference data.
 */

/** Sections only staff see; they stay in English for the added languages. */
export const STAFF_SECTIONS = [
  "rp",
  "sum",
  "adm",
  "admin",
  "fin",
  "ci",
  "ret",
  "tl",
  "desk",
  "sch",
  "reg",
  "rf",
  "mk",
  "bd",
  "tk",
  "fp",
  "lg",
  "xo",
  "eo",
  "acad",
  "nacat",
  "nlm",
  "pt",
  "rpt",
] as const;

type Tree = { [k: string]: string | Tree };

export function flatten(obj: object, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[key] = v;
    else if (v && typeof v === "object") flatten(v, key, out);
  }
  return out;
}

/** English source of every candidate-facing message key. */
export function candidateMessages(): Record<string, string> {
  const all = flatten(en);
  const staff = new Set<string>(STAFF_SECTIONS);
  // Keep admin strings out too (news.adm*, pub.a* / pub.k* / pub.s* labels of the staff page).
  return Object.fromEntries(Object.entries(all).filter(([k]) => !staff.has(k.split(".")[0]) && !/^(news\.adm|pub\.(a[A-Z]|k[A-Z]|s[A-Z]|e\.))/.test(k)));
}

export const UI_TAG = (l: Locale) => `ui-${l}`;

/** Approved translations for one language: { key: text }. Cached; staff saves revalidate the tag. */
export function uiTranslations(locale: Locale): Promise<Record<string, string>> {
  return unstable_cache(async () => {
    const { data, error } = await publicClient()
      .from("translation_records")
      .select("entity_code, content, version")
      .eq("entity_type", "ui_string").eq("field_name", "text")
      .eq("locale_code", DB_LOCALE[locale]).eq("translation_status", "APPROVED")
      .order("version", { ascending: true })
      .limit(5000);
    if (error || !data) return {};
    const out: Record<string, string> = {};
    for (const r of data) if (r.content) out[r.entity_code] = r.content;
    return out;
  }, ["ui-bundle", locale], { tags: [UI_TAG(locale)], revalidate: 600 })();
}

/** Translations shipped with the code (src/i18n/messages/added/<lang>.json, flat keys). */
export async function shipped(locale: Locale): Promise<Record<string, string>> {
  try {
    return (await import(`./messages/added/${locale}.json`)).default as Record<string, string>;
  } catch {
    return {};
  }
}

/** English, then the translations shipped with the code, then approved DB translations (staff edits win). */
export async function mergedMessages(locale: Locale): Promise<object> {
  const db = await uiTranslations(locale).catch(() => ({}) as Record<string, string>);
  const tr = { ...(await shipped(locale)), ...db };
  const out = structuredClone(en) as unknown as Tree;
  for (const [key, text] of Object.entries(tr)) {
    const parts = key.split(".");
    let cur: Tree = out;
    for (const p of parts.slice(0, -1)) {
      const next = cur[p];
      if (!next || typeof next !== "object") { cur = {}; break; }
      cur = next;
    }
    const last = parts[parts.length - 1];
    if (typeof cur[last] === "string") cur[last] = text;
  }
  return out;
}
