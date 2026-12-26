import { getLocale } from "@/i18n/server";
import { LOCALE_LABEL } from "@/i18n/config";
import { loadSession, type ExamSession } from "./theory";
import { sessionTranslations } from "./translations";

/** The paper as the exam room shows it: questions, saved answers and, where approved, their translation. */
export async function openTheory(sessionId: string): Promise<ExamSession> {
  const session = await loadSession(sessionId);
  if (!session) return session;
  const locale = await getLocale();
  const tr = await sessionTranslations(sessionId, locale);
  if (Object.keys(tr.items).length) {
    session.translations = tr.items;
    session.translationLabel = LOCALE_LABEL[locale];
  }
  return session;
}
