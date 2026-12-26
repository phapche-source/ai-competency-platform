import "server-only";
import { createHmac } from "node:crypto";
import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";

/** Addresses that belong to this server or a private network. An outside party must not be able to point us at them. */
const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as const) blocked.addSubnet(net, bits, "ipv4");
// Only global unicast IPv6 (2000::/3) is public; the ranges below are the exceptions inside it.
for (const [net, bits] of [["2001:db8::", 32], ["2002::", 16], ["2001::", 32]] as const) blocked.addSubnet(net, bits, "ipv6");
const global6 = new BlockList();
global6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return !blocked.check(ip, "ipv4");
  return v === 6 && global6.check(ip, "ipv6") && !blocked.check(ip, "ipv6");
}

export type Sent = { ok: boolean; status: number | null; error: string | null };

/**
 * Posts JSON to an outside address. The host is looked up once, checked, and the connection goes to exactly that
 * address, so a name that changes its answer afterwards cannot lead inside. Redirects are not followed.
 */
export async function postJson(url: string, body: string, headers: Record<string, string>): Promise<Sent> {
  const fail = (error: string, status: number | null = null): Sent => ({ ok: false, status, error });
  let u: URL;
  try { u = new URL(url); } catch { return fail("BAD_URL"); }
  // Only for a test receiver on a developer's own machine; never honoured by a production build.
  const local = process.env.NODE_ENV !== "production" && process.env.OUTBOUND_TEST_HOST === u.host;
  if (!local && u.protocol !== "https:") return fail("URL_NOT_HTTPS");
  let address: string, family: number;
  try {
    const all = await lookup(u.hostname.replace(/^\[|\]$/g, ""), { all: true });
    if (!all.length || (!local && all.some((a) => !isPublicAddress(a.address)))) return fail("ADDRESS_NOT_PUBLIC");
    ({ address, family } = all[0]);
  } catch { return fail("HOST_NOT_FOUND"); }

  return new Promise((resolve) => {
    const req = (u.protocol === "https:" ? httpsRequest : httpRequest)(u, {
      method: "POST", signal: AbortSignal.timeout(10_000),
      lookup: (_h, o, cb) => (o.all ? (cb as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [{ address, family }]) : cb(null, address, family)),
      headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), "user-agent": "AIVAC-Webhook/1", ...headers },
    }, (res) => {
      const status = res.statusCode ?? 0;
      res.destroy();
      resolve(status >= 200 && status < 300 ? { ok: true, status, error: null } : fail(status >= 300 && status < 400 ? "REDIRECT_NOT_FOLLOWED" : `HTTP ${status}`, status));
    });
    req.on("error", (e) => resolve(fail(e.name === "AbortError" || e.name === "TimeoutError" ? "TIMEOUT" : e.message.slice(0, 200))));
    req.end(body);
  });
}

/** The receiver computes the same value from the raw body and compares; the time stops old messages being replayed. */
export function signature(secret: string, body: string, at = Math.floor(Date.now() / 1000)): string {
  return `t=${at},v1=${createHmac("sha256", secret).update(`${at}.${body}`).digest("hex")}`;
}
