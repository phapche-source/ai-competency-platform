import type { NextRequest } from "next/server";
import { failure, reply, sameOrigin, UUID } from "@/lib/exam/api";
import { submitTheory } from "@/lib/exam/theory";

/** Hands in the theory exam. Safe to repeat: a submitted exam just answers ok again. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ error: "BAD_REQUEST" }, 400);
  try {
    await submitTheory(sessionId);
    return reply({ ok: true, next: `/thi/${sessionId}/ket-qua` });
  } catch (e) {
    return failure(e, "exam.errSubmit");
  }
}
