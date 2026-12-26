import type { NextRequest } from "next/server";
import { failure, reply, sameOrigin, UUID } from "@/lib/exam/api";
import { examCall } from "@/lib/exam/theory";
import type { RoomState } from "@/lib/exam/room";

type Params = { params: Promise<{ sessionId: string }> };

/** Deadline, pause, messages and rules of the candidate's own exam (theory and practical). */
export async function GET(req: NextRequest, { params }: Params) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ error: "BAD_REQUEST" }, 400);
  try {
    return reply({ room: await examCall<RoomState>("app_room_state", { p_session: sessionId }) });
  } catch (e) {
    return failure(e, "exam.errOpen");
  }
}

/** help: call the proctor. seen: messages read. biometric: the separate consent for face analysis. key: opens the offline work file. */
export async function POST(req: NextRequest, { params }: Params) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ error: "BAD_REQUEST" }, 400);
  const b = (await req.json().catch(() => null)) as { do?: string; text?: string; granted?: boolean } | null;
  try {
    if (b?.do === "help") await examCall("app_room_help", { p_session: sessionId, p_body: String(b.text ?? "").slice(0, 500) });
    else if (b?.do === "seen") await examCall("app_room_seen", { p_session: sessionId });
    else if (b?.do === "biometric") await examCall("app_biometric_consent", { p_granted: b.granted === true });
    else if (b?.do === "key") return reply({ ok: true, key: await examCall<string>("app_paper_key", { p_session_id: sessionId }) });
    else return reply({ error: "BAD_REQUEST" }, 400);
    return reply({ ok: true });
  } catch (e) {
    return failure(e, "exam.errSave");
  }
}
