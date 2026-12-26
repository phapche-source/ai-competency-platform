import { dateLocale, type Locale } from "@/i18n/config";

/** Date and time in Vietnam, short form. */
export const vnTime = (locale: Locale, iso?: string | null) =>
  iso ? new Date(iso).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "—";
export const vnDate = (locale: Locale, iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) : "—";
