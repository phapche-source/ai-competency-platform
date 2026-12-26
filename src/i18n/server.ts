import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, translate, type Locale, type MessageKey, type Vars } from "./config";
import en from "./messages/en";
import vi from "./messages/vi";
import { ExamError } from "@/lib/exam/theory";
import { mergedMessages } from "./ui-bundle";

export const MESSAGES = { vi, en } as const;

/** Messages for a language: built-in files for vi/en, English + DB translations for the rest. */
export async function messagesFor(locale: Locale): Promise<object> {
  if (locale === "vi" || locale === "en") return MESSAGES[locale];
  return mergedMessages(locale);
}

export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(c)) return c;
  const al = (await headers()).get("accept-language") ?? "";
  const first = al.split(",")[0]?.trim().slice(0, 2).toLowerCase();
  return isLocale(first) ? first : DEFAULT_LOCALE;
}

export const getT = cache(async () => {
  const locale = await getLocale();
  const messages = await messagesFor(locale);
  return { locale, messages, t: (key: MessageKey, vars?: Vars) => translate(messages, key, vars) };
});

/**
 * What to show of a database or service error. Our own Vietnamese messages are kept; technical
 * ones go to the server log under a short code that the person can read out to the organizers.
 */
export async function friendlyDetail(raw: string): Promise<string> {
  if (/[ạảãâầấậẩẫăằắặẳẵẹẻẽêềếệểễịỉĩọỏõôồốộổỗơờớợởỡụủũưừứựửữỳỵỷỹđ]/i.test(raw)) return raw.replace(/^[A-Z_]+:\s*/, "");
  const { t } = await getT();
  const ref = Math.random().toString(36).slice(2, 7).toUpperCase();
  console.error(`[error ${ref}] ${raw}`);
  return t("sys.busy", { code: ref });
}

/** Translate an ExamError (or anything else) into the user's language. */
export async function examErrorText(e: unknown, fallback: MessageKey): Promise<string> {
  const { t } = await getT();
  if (e instanceof ExamError) {
    if (e.code === "OTHER") return t("exam.errors.OTHER", { msg: await friendlyDetail(e.detail) });
    return t(`exam.errors.${e.code}` as MessageKey);
  }
  console.error("[exam]", e);
  return t(fallback);
}
