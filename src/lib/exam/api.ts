import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { hasSession } from "@/lib/auth";
import { examErrorText, getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { ExamError } from "./theory";
import type { ItemResult, Outcome } from "./outbox";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_ITEMS = 25;

const noStore = { "cache-control": "no-store" };
export const reply = (body: object, status = 200) => NextResponse.json({ now: Date.now(), ...body }, { status, headers: noStore });

/** Requests sent by our own pages only: the session cookie alone is not enough to change an exam. */
export function sameOrigin(req: NextRequest) {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return !!origin && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** What the browser should do with a change after this error. */
export function outcomeOf(e: unknown): Outcome {
  const code = e instanceof ExamError ? e.code : "OTHER";
  if (code === "TIME_UP" || code === "SESSION_CLOSED" || code === "ALREADY_SUBMITTED") return "closed";
  if (code === "NOT_AUTHENTICATED" || code === "FORBIDDEN" || code === "NOT_FOUND") return "auth";
  if (e instanceof ExamError && /BAD_PATH|UNKNOWN_TASK/.test(e.detail)) return "drop";
  if (code === "ITEM_NOT_IN_SESSION" || code === "BAD_ANSWER_FORMAT" || code === "UNKNOWN_OPTION") return "drop";
  return "retry";
}

type Item = { id: string; value: unknown };

/** Shared body of the two save routes: checks the request, then saves each change and reports it separately. */
export async function saveBatch(
  req: NextRequest, sessionId: string, valid: (i: Item) => boolean, save: (i: Item) => Promise<unknown>,
) {
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ error: "BAD_REQUEST" }, 400);
  const body = (await req.json().catch(() => null)) as { items?: Item[] } | null;
  const items = body?.items;
  if (!Array.isArray(items) || !items.length || items.length > MAX_ITEMS || !items.every((i) => i && typeof i.id === "string"))
    return reply({ error: "BAD_REQUEST" }, 400);
  if (!(await hasSession())) {
    const { t } = await getT();
    return reply({ results: items.map((i) => ({ id: i.id, outcome: "auth", error: t("exam.errors.NOT_AUTHENTICATED") }) satisfies ItemResult) }, 401);
  }
  const results: ItemResult[] = [];
  const one = async (i: Item): Promise<ItemResult> => {
    if (!valid(i)) return { id: i.id, outcome: "drop", error: (await getT()).t("exam.errAnswer") };
    try {
      await save(i);
      return { id: i.id, outcome: "ok" };
    } catch (e) {
      return { id: i.id, outcome: outcomeOf(e), error: await examErrorText(e, "exam.errSave") };
    }
  };
  // A few at a time: a candidate coming back online must not take every database connection.
  for (let n = 0; n < items.length; n += 4) results.push(...(await Promise.all(items.slice(n, n + 4).map(one))));
  return reply({ results });
}

export async function failure(e: unknown, fallback: MessageKey) {
  return reply({ ok: false, outcome: outcomeOf(e), error: await examErrorText(e, fallback) });
}
