/**
 * Supported interface languages. To add a language: add its code here,
 * create src/i18n/messages/<code>.ts with the same keys as vi.ts (TypeScript
 * enforces that), and content falls back lang → en → vi until translated.
 */
export const LOCALES = ["vi", "en", "zh", "ja", "ko", "fr", "de", "es", "it", "ru", "pt", "th", "id", "lo", "km"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "vi";
/** Languages whose interface text ships in the code; the others are translated in the DB (Admin → Languages). */
export const BUILT_IN_LOCALES = ["vi", "en"] as const;
export const LOCALE_LABEL: Record<Locale, string> = {
  vi: "Tiếng Việt", en: "English", zh: "简体中文", ja: "日本語", ko: "한국어", fr: "Français", de: "Deutsch",
  es: "Español", it: "Italiano", ru: "Русский", pt: "Português", th: "ไทย", id: "Bahasa Indonesia", lo: "ລາວ", km: "ខ្មែរ",
};
/** English name of each language (for AI prompts and admin pages). */
export const LOCALE_ENGLISH: Record<Locale, string> = {
  vi: "Vietnamese", en: "English", zh: "Simplified Chinese", ja: "Japanese", ko: "Korean", fr: "French", de: "German",
  es: "Spanish", it: "Italian", ru: "Russian", pt: "Portuguese (Brazil)", th: "Thai", id: "Indonesian", lo: "Lao", km: "Khmer",
};
/** Database locale codes (table locales / translation_records). */
export const DB_LOCALE: Record<Locale, string> = {
  vi: "vi-VN", en: "en-US", zh: "zh-CN", ja: "ja-JP", ko: "ko-KR", fr: "fr-FR", de: "de-DE",
  es: "es-ES", it: "it-IT", ru: "ru-RU", pt: "pt-BR", th: "th-TH", id: "id-ID", lo: "lo-LA", km: "km-KH",
};
/** BCP 47 tag for dates and numbers. */
export function dateLocale(l: Locale | string | null | undefined): string {
  if (l === "en") return "en-GB";
  return isLocale(l) ? DB_LOCALE[l] : "vi-VN";
}
/** Which of the bilingual {vi,en} DB columns to show: Vietnamese for vi, English for every other language. */
export function contentLang(l: Locale | string | null | undefined): "vi" | "en" {
  return l === "vi" || !l ? "vi" : "en";
}
export const LOCALE_COOKIE = "lang";

export function isLocale(x: unknown): x is Locale {
  return typeof x === "string" && (LOCALES as readonly string[]).includes(x);
}

/** Pick a value from multilingual content ({vi,en,...} jsonb or a plain string) with fallback. */
export function pickLang(v: unknown, locale: Locale, ...prefixes: string[]): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v !== "object") return String(v);
  const o = v as Record<string, unknown>;
  const order = [locale, "en", "vi", ...LOCALES];
  for (const p of prefixes.length ? prefixes : [""]) {
    for (const l of order) {
      const val = o[p ? `${p}_${l}` : l];
      if (typeof val === "string" && val.trim()) return val;
    }
  }
  return "";
}

type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type MessageKey = Leaves<typeof import("./messages/vi").default>;
export type Vars = Record<string, string | number>;

export function translate(messages: object, key: string, vars?: Vars): string {
  let cur: unknown = messages;
  for (const part of key.split(".")) cur = (cur as Record<string, unknown> | undefined)?.[part];
  let s = typeof cur === "string" ? cur : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
