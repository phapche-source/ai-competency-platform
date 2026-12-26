import type { NextRequest } from "next/server";
import { saveBatch, UUID } from "@/lib/exam/api";
import { examCall } from "@/lib/exam/theory";
import type { RoomAnswer, RoomFile } from "@/lib/nls/types";

type Work = { answer: RoomAnswer; files: RoomFile[] };
const isText = (x: unknown, max: number) => typeof x === "string" && x.length <= max;
const isWork = (v: unknown): v is Work => {
  const w = v as Work | null;
  return !!w?.answer && isText(w.answer.text, 40_000) && isText(w.answer.links, 4000) && isText(w.answer.ai_use, 4000)
    && Array.isArray(w.files) && w.files.length <= 10 && w.files.every((f) => isText(f?.path, 300) && isText(f?.name, 200));
};

/** Saves the work on practical tasks. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return saveBatch(req, sessionId, (i) => UUID.test(i.id) && isWork(i.value), (i) => {
    const w = i.value as Work;
    return examCall("ap_practical_save", { p_task: i.id, p_answer: w.answer, p_files: w.files.map(({ path, name }) => ({ path, name })) });
  });
}
