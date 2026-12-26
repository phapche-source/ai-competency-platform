import type { NextRequest } from "next/server";
import { saveBatch } from "@/lib/exam/api";
import { savePractical, type SavePayload } from "@/lib/exam/practical";
import { validPayload } from "@/lib/exam/validate";

/** Saves the text, files and AI log of practical tasks, and the declaration. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return saveBatch(req, sessionId, (i) => validPayload(i.value), (i) => savePractical(sessionId, i.value as SavePayload));
}
