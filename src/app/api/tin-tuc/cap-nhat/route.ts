import { NextResponse, type NextRequest } from "next/server";
import { runNewsIngest } from "@/lib/news/ingest";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Optional external trigger for the daily news run (e.g. a Railway cron or uptime pinger):
 * POST with "Authorization: Bearer <NEWS_INGEST_SECRET>". Skips if a run happened in the last 20 hours.
 */
export async function POST(req: NextRequest) {
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i);
  const secret = process.env.NEWS_INGEST_SECRET ?? "";
  if (!m || secret.length < 24 || m[1].trim() !== secret) return NextResponse.json({ ok: false }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...(await runNewsIngest("cron")) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e).slice(0, 200) }, { status: 500 });
  }
}
