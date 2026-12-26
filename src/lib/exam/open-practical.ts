import "server-only";
import { getLocale } from "@/i18n/server";
import { loadPractical, taskSlots, uploadPolicy, type UploadPolicy, type PracticalSession, type TaskSlot } from "./practical";
import { overlayPractical, sessionTranslations } from "./translations";

export type PracticalPaper = { session: PracticalSession; slots: TaskSlot[]; policy: UploadPolicy };

/** The practical paper as the exam room shows it, with approved translations. */
export async function openPractical(sessionId: string): Promise<PracticalPaper | null> {
  const [session, policy] = await Promise.all([loadPractical(sessionId), uploadPolicy()]);
  if (!session) return null;
  if (session.started_at) overlayPractical(session, await sessionTranslations(sessionId, await getLocale()));
  return { session, slots: session.started_at ? taskSlots(session) : [], policy };
}
