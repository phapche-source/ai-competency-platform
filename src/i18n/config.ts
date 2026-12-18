/**
 * Supported interface languages. To add a language: add its code here,
 * create src/i18n/messages/<code>.ts with the same keys as vi.ts (TypeScript
 * enforces that), and content falls back lang → en → vi until translated.
 */
export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "vi";
export const LOCALE_LABEL: Record<Locale, string> = { vi: "Tiếng Việt", en: "English" };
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
