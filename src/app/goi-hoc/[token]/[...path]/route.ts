import type { NextRequest } from "next/server";
import { publicClient } from "@/lib/supabase/public";
import { scormShim } from "@/lib/learn/scorm-shim";

/**
 * Serves imported learning packages. Package code is somebody else's, so every reply is sandboxed: it runs in an
 * origin of its own, without the visitor's cookies, and its only key is the short-lived token in the address.
 */
const CORS = {
  "access-control-allow-origin": "*", "access-control-allow-methods": "GET, PUT, POST, OPTIONS", "access-control-allow-headers": "authorization, content-type, x-experience-api-version, if-match, if-none-match", "access-control-max-age": "600",
};
const BASE = { ...CORS, "content-security-policy": "sandbox allow-scripts allow-forms allow-popups; frame-ancestors 'self'", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "private, max-age=600" };
const LIVE = { ...BASE, "cache-control": "no-store", "x-experience-api-version": "1.0.3" };
type Ctx = { params: Promise<{ token: string; path: string[] }> };
const TOKEN = /^[0-9a-f]{64}$/;
const none = () => new Response("Not found", { status: 404, headers: BASE });

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

export async function GET(req: NextRequest, { params }: Ctx) {
  const { token, path } = await params;
  if (!TOKEN.test(token)) return none();
  const db = publicClient();
  if (path[0] === "__xapi") {
    // Launch data and saved state live together under the package's state document.
    if (path[1] !== "activities" || path[2] !== "state") return Response.json(path[1] === "statements" ? { statements: [], more: "" } : {}, { status: path[1] === "statements" ? 200 : 404, headers: LIVE });
    const id = req.nextUrl.searchParams.get("stateId") ?? "";
    if (id === "LMS.LaunchData") return Response.json({ contextTemplate: { extensions: { "https://w3id.org/xapi/cmi5/context/extensions/sessionid": token.slice(0, 32) } }, launchMode: "Normal", moveOn: "CompletedOrPassed" }, { headers: LIVE });
    const { data } = await db.rpc("app_pkg_state", { p_token: token });
    const doc = (data as Record<string, string> | null)?.[`xapi:${id}`];
    return doc === undefined ? new Response("", { status: 404, headers: LIVE }) : new Response(doc, { headers: { ...LIVE, "content-type": "application/octet-stream" } });
  }
  const { data } = await db.rpc("app_pkg_file", { p_token: token, p_path: path.map(decodeURIComponent).join("/") });
  const f = data as { mime: string; base64: string; kind: string; state: Record<string, string> | null } | null;
  if (!f) return none();
  let body: Buffer | string = Buffer.from(f.base64, "base64");
  if (f.mime.startsWith("text/html") && f.kind.startsWith("SCORM")) {
    const html = body.toString("utf8"), shim = scormShim(`/goi-hoc/${token}/__commit`, f.state ?? {});
    const at = html.match(/<head[^>]*>/i) ?? html.match(/<html[^>]*>/i);
    body = at ? html.replace(at[0], () => at[0] + shim) : shim + html;
    return new Response(body, { headers: { ...LIVE, "content-type": f.mime } });
  }
  return new Response(new Uint8Array(body), { headers: { ...BASE, "content-type": f.mime } });
}

async function write(req: NextRequest, { params }: Ctx) {
  const { token, path } = await params;
  if (!TOKEN.test(token)) return none();
  const db = publicClient();
  if (path[0] === "__fetch") return Response.json({ "auth-token": "bGVhcm5lcjo=" }, { headers: LIVE });
  const text = await req.text();
  if (text.length > 400_000) return new Response("", { status: 413, headers: LIVE });
  if (path[0] === "__xapi" && path[1] === "activities" && path[2] === "state") {
    await db.rpc("app_pkg_commit", { p_token: token, p_data: { [`xapi:${(req.nextUrl.searchParams.get("stateId") ?? "").slice(0, 100)}`]: text } });
    return new Response(null, { status: 204, headers: LIVE });
  }
  let json: unknown;
  try { json = JSON.parse(text); } catch { return new Response("", { status: 400, headers: LIVE }); }
  if (path[0] === "__commit") {
    const { data } = await db.rpc("app_pkg_commit", { p_token: token, p_data: json });
    return Response.json({ ok: data === true }, { headers: LIVE });
  }
  if (path[0] === "__xapi" && path[1] === "statements") {
    const id = req.nextUrl.searchParams.get("statementId");
    const { data } = await db.rpc("app_pkg_statement", { p_token: token, p_statements: id ? { ...(json as object), id } : json });
    if (!data) return new Response("", { status: 403, headers: LIVE });
    return req.method === "PUT" ? new Response(null, { status: 204, headers: LIVE }) : Response.json(data, { headers: LIVE });
  }
  return none();
}
export const POST = write;
export const PUT = write;
