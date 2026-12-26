import type { NextRequest } from "next/server";
import { outcomeOf, reply, sameOrigin, UUID } from "@/lib/exam/api";
import { examCall } from "@/lib/exam/theory";
import { nlsError } from "@/lib/nls/api";

/** Hands in the theory part, or the practical part with { part: "practical" }. Safe to repeat. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ error: "BAD_REQUEST" }, 400);
  const body = (await req.json().catch(() => null)) as { part?: string } | null;
  try {
    await examCall(body?.part === "practical" ? "ap_practical_submit" : "ap_submit_theory", { p_session: sessionId });
    return reply({ ok: true, next: `/nang-luc-so/${sessionId}` });
  } catch (e) {
    return reply({ ok: false, outcome: outcomeOf(e), error: await nlsError(e) });
  }
}
