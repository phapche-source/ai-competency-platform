import { NextResponse, type NextRequest } from "next/server";
import { sendSamples } from "@/lib/email/lifecycle-samples";

export const dynamic = "force-dynamic";

/**
 * Sends samples of the scheduled emails for review: POST with "Authorization: Bearer <EMAIL_WORKER_SECRET>".
 * The recipient comes only from the server variable EMAIL_TEST_TO, never from the request.
 * Calls within the same hour share an idempotency key, so a retry does not send twice.
 */
export async function POST(req: NextRequest) {
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i);
  const secret = process.env.EMAIL_WORKER_SECRET ?? "";
  if (!m || secret.length < 24 || m[1].trim() !== secret) return NextResponse.json({ ok: false }, { status: 401 });
  const to = process.env.EMAIL_TEST_TO ?? "";
  if (!to) return NextResponse.json({ ok: false, error: "EMAIL_TEST_TO missing" }, { status: 409 });
  const results = await sendSamples(to, new Date().toISOString().slice(0, 13));
  return NextResponse.json({ ok: results.every((r) => r.status === "SENT"), results });
}
