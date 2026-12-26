import "server-only";
import { postJson, signature, type Sent } from "@/lib/integration/send";
import { publicClient } from "@/lib/supabase/public";

type Item = { id: string; kind: "WEBHOOK" | "XAPI"; type: string; payload: Record<string, unknown>; url: string | null; secret: string | null };

/** Sends waiting webhooks and xAPI statements. A failed one is tried again up to 7 times over about two days. */
export async function sendOutbound() {
  const db = publicClient();
  const secret = process.env.EMAIL_WORKER_SECRET ?? "";
  const { data, error } = await db.rpc("app_outbox_claim", { p_secret: secret });
  if (error) throw new Error(error.message);
  const { items, xapi } = data as { items: Item[]; xapi: { on: boolean; endpoint: string | null } | null };
  const user = process.env.XAPI_LRS_KEY, pass = process.env.XAPI_LRS_SECRET;
  let sent = 0;
  await Promise.all(items.map(async (i) => {
    let r: Sent;
    if (i.kind === "WEBHOOK") {
      const body = JSON.stringify({ id: i.id, ...i.payload });
      r = await postJson(i.url ?? "", body, { "x-aivac-event": i.type, "x-aivac-delivery": i.id, "x-aivac-signature": signature(i.secret ?? "", body) });
    } else if (!xapi?.on || !xapi.endpoint || !user || !pass) {
      r = { ok: false, status: null, error: "LRS_NOT_CONFIGURED" };
    } else {
      r = await postJson(`${xapi.endpoint}/statements`, JSON.stringify([i.payload]), { "x-experience-api-version": "1.0.3", authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}` });
      // The LRS already has this statement: an earlier answer was lost on the way.
      if (r.status === 409) r = { ok: true, status: 409, error: null };
    }
    if (r.ok) sent++;
    const done = await db.rpc("app_outbox_done", { p_secret: secret, p_id: i.id, p_ok: r.ok, p_status: r.status, p_error: r.error });
    if (done.error) console.error("[outbound] could not record a delivery:", done.error.message);
  }));
  return { claimed: items.length, sent };
}
