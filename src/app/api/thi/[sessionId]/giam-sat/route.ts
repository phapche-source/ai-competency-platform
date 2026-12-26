import type { NextRequest } from "next/server";
import { reply, sameOrigin, UUID } from "@/lib/exam/api";
import { recordEvent, recordSnapshot } from "@/lib/proctor/record";

/** Webcam photos and proctoring events. Separate from saving answers, so a slow photo never delays an answer. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ ok: false, error: "BAD_INPUT" }, 400);
  const form = await req.formData().catch(() => null);
  if (!form) return reply({ ok: false, error: "BAD_INPUT" }, 400);
  form.set("sessionId", sessionId);
  return reply(form.has("type") ? await recordEvent(form) : await recordSnapshot(form));
}
