import type { NextRequest } from "next/server";
import { saveBatch, UUID } from "@/lib/exam/api";
import { saveAnswer, type ExamAnswer } from "@/lib/exam/theory";
import { validAnswer } from "@/lib/exam/validate";

type Change = { answer: ExamAnswer | null; flagged: boolean };
const isChange = (v: unknown): v is Change => !!v && typeof v === "object" && validAnswer((v as Change).answer) && typeof (v as Change).flagged === "boolean";

/** Saves answers (theory, and Part 1 of the practical exam). Each answer is confirmed on its own. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return saveBatch(req, sessionId, (i) => UUID.test(i.id) && isChange(i.value), (i) => {
    const v = i.value as Change;
    return saveAnswer(sessionId, i.id, v.answer, v.flagged);
  });
}
