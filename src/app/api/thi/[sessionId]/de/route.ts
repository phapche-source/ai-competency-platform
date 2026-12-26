import type { NextRequest } from "next/server";
import { failure, reply, sameOrigin, UUID } from "@/lib/exam/api";
import { getLocale } from "@/i18n/server";
import { inTurn } from "@/lib/gate";
import { beginTheory, examCall } from "@/lib/exam/theory";
import type { EncryptedPaper } from "@/lib/exam/room";

type Params = { params: Promise<{ sessionId: string }> };

/** The encrypted paper, fetched during check-in so that opening the exam needs almost no network. */
export async function GET(req: NextRequest, { params }: Params) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ error: "BAD_REQUEST" }, 400);
  // Other languages need approved translations on top, so they open the usual way.
  const locale = await getLocale();
  if (locale !== "vi" && locale !== "en") return reply({ paper: null });
  try {
    return reply({ paper: await inTurn("preload", 3, () => examCall<EncryptedPaper | null>("app_paper_preload", { p_session_id: sessionId })) });
  } catch (e) {
    return failure(e, "exam.errOpen");
  }
}

/** Starts the clock and hands over the key of the paper the browser already holds. */
export async function POST(req: NextRequest, { params }: Params) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ error: "BAD_REQUEST" }, 400);
  try {
    const clock = await beginTheory(sessionId);
    return reply({ ok: true, clock, key: await examCall<string>("app_paper_key", { p_session_id: sessionId }) });
  } catch (e) {
    return failure(e, "exam.errStart");
  }
}
