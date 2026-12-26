import { dateLocale, type Locale } from "@/i18n/config";

/** Date and time in Vietnam, or a dash. */
export const whenVn = (s: string | null | undefined, locale: Locale) =>
  s ? new Date(s).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "–";

export const dayVn = (s: string | null | undefined, locale: Locale) =>
  s ? new Date(s.length === 10 ? `${s}T00:00:00+07:00` : s).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) : "–";
