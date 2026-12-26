import type { NextRequest } from "next/server";
import { failure, reply, sameOrigin, UUID } from "@/lib/exam/api";
import { getT } from "@/i18n/server";
import { ExamError } from "@/lib/exam/theory";
import { savePractical, submitPractical, submitPracticalTask } from "@/lib/exam/practical";
import { validSeq } from "@/lib/exam/validate";

/**
 * Hands in one task ({ seq }) or the whole practical exam ({ declaration }). The browser saves
 * its work first. For L4/L5 the database may answer PARTIAL: the 2-day project stays open.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const body = (await req.json().catch(() => null)) as { seq?: number; declaration?: boolean } | null;
  if (!UUID.test(sessionId) || !sameOrigin(req) || !body) return reply({ error: "BAD_REQUEST" }, 400);
  try {
    if (body.seq !== undefined) {
      if (!validSeq(body.seq)) return reply({ error: "BAD_REQUEST" }, 400);
      const r = await submitPracticalTask(sessionId, body.seq);
      return reply({ ok: true, at: r.submitted_at ?? new Date().toISOString() });
    }
    // Without the declaration the database accepts the work only once the time is over.
    if (body.declaration) await savePractical(sessionId, { declaration: true }).catch((e) => {
      if (!(e instanceof ExamError) || !["TIME_UP", "SESSION_CLOSED"].includes(e.code)) throw e;
    });
    const r = await submitPractical(sessionId);
    return reply({ ok: true, next: `/thuc-hanh/${sessionId}?${r.status === "PARTIAL" ? "partial" : "submitted"}=1` });
  } catch (e) {
    if (e instanceof ExamError && e.detail.includes("DECLARATION_REQUIRED"))
      return reply({ ok: false, outcome: "drop", error: (await getT()).t("prac.needDeclaration") });
    return failure(e, "exam.errSubmit");
  }
}
