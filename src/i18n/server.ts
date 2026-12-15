import "server-only";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, translate, type Locale, type MessageKey, type Vars } from "./config";
import en from "./messages/en";
import vi from "./messages/vi";

export const MESSAGES = { vi, en } as const;

export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(c)) return c;
  const al = (await headers()).get("accept-language") ?? "";
  const first = al.split(",")[0]?.trim().slice(0, 2).toLowerCase();
  return isLocale(first) ? first : DEFAULT_LOCALE;
}

export async function getT() {
  const locale = await getLocale();
  const messages = MESSAGES[locale];
  return { locale, messages, t: (key: MessageKey, vars?: Vars) => translate(messages, key, vars) };
}

/** Translate an ExamError (or anything else) into the user's language. */
export async function examErrorText(e: unknown, fallback: MessageKey): Promise<string> {
  const { t } = await getT();
  if (e && typeof e === "object" && "code" in e && typeof (e as { code: unknown }).code === "string") {
    const { code, detail } = e as { code: string; detail?: string };
    return t(`exam.errors.${code}` as MessageKey, { msg: detail ?? "" });
  }
  return t(fallback);
}
