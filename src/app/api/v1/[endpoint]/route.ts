import type { NextRequest } from "next/server";
import { publicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";
const MAX = 5 * 1024 * 1024;
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store", ...(status === 429 ? { "retry-after": "60" } : {}), ...(status === 401 ? { "www-authenticate": "Bearer" } : {}) } });

/** API for schools and partners. The database checks the key, its scopes, its end date and its rate, and logs each call. */
async function call(req: NextRequest, endpoint: string, params: Record<string, unknown>) {
  const key = req.headers.get("authorization")?.match(/^Bearer\s+(\S{20,200})$/i)?.[1];
  if (!key) return reply(401, { error: "INVALID_API_KEY" });
  const { data, error } = await publicClient().rpc("app_partner_api", { p_key: key, p_endpoint: endpoint, p_params: params, p_hint: req.headers.get("user-agent") });
  if (error) { console.error("[api v1]", error.message); return reply(500, { error: "SERVER_ERROR" }); }
  const { status, ...body } = data as { status: number };
  return reply(status, body);
}

type Ctx = { params: Promise<{ endpoint: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { endpoint } = await params;
  if (!["me", "candidates", "results", "learners"].includes(endpoint)) return reply(404, { error: "ENDPOINT_NOT_FOUND" });
  const q = req.nextUrl.searchParams;
  return call(req, endpoint, { since: q.get("since"), limit: q.get("limit"), offset: q.get("offset") });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  if ((await params).endpoint !== "learners") return reply(404, { error: "ENDPOINT_NOT_FOUND" });
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return reply(413, { error: "TOO_LARGE" });
  const text = await req.text();
  if (text.length > MAX) return reply(413, { error: "TOO_LARGE" });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return reply(400, { error: "BAD_JSON" }); }
  if (!body || typeof body !== "object" || !Array.isArray((body as { learners?: unknown }).learners)) return reply(400, { error: "NO_ROWS" });
  const b = body as { learners: unknown[]; full?: boolean; dry_run?: boolean };
  return call(req, "learners.write", { learners: b.learners, full: b.full === true, dry_run: b.dry_run === true });
}
