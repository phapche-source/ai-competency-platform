import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

const MAX_BYTES = 512 * 1024;

/** Device test: tiny response for latency, or ?bytes=N of filler for a download-speed estimate. */
export function GET(req: NextRequest) {
  const n = Math.min(MAX_BYTES, Math.max(0, Number(req.nextUrl.searchParams.get("bytes")) || 0));
  const headers = { "cache-control": "no-store, max-age=0", "content-type": n ? "application/octet-stream" : "application/json" };
  if (!n) return new NextResponse(JSON.stringify({ t: Date.now() }), { headers });
  return new NextResponse(new Uint8Array(n).fill(97), { headers });
}
