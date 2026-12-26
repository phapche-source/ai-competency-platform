import { NextResponse, type NextRequest } from "next/server";
import { publicClient } from "@/lib/supabase/public";

const MAX_BYTES = 1_000_000;

/**
 * For a school's or a department's own system: adds candidates to an exam event of that organisation.
 * POST { "event": "NH-K-XXXXXX", "rows": [{ full_name, email, dob, grade, class, school, external_id, branch, base, guardian_consent }] }
 * with header "Authorization: Bearer <key>". Each row is answered separately; valid rows are saved.
 */
export async function POST(req: NextRequest) {
  const json = (body: object, status: number) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
  const key = req.headers.get("authorization")?.match(/^Bearer\s+(\S{20,100})$/)?.[1];
  if (!key) return json({ error: "NOT_AUTHORIZED" }, 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return json({ error: "TOO_LARGE" }, 413);
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return json({ error: "TOO_LARGE" }, 413);
  let body: { event?: unknown; rows?: unknown } | null = null;
  try { body = JSON.parse(raw); } catch { /* answered below */ }
  if (typeof body?.event !== "string" || !Array.isArray(body.rows)) return json({ error: "BAD_REQUEST" }, 400);
  const { data, error } = await publicClient().rpc("ap_api_roster", { p_key: key, p_event_code: body.event, p_rows: body.rows });
  if (!error) return json(data as object, 200);
  const code = error.message.match(/\b[A-Z]{2,}(?:_[A-Z]+)+\b/)?.[0];
  if (!code) console.error("[roster api]", error.message);
  return json({ error: code ?? "SERVER_ERROR" }, code === "NOT_AUTHORIZED" ? 401 : code ? 422 : 500);
}
