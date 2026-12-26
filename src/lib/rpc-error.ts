import type { MessageKey, Vars } from "@/i18n/config";

type T = (key: MessageKey, vars?: Vars) => string;

/** Turns a database error such as "SESSION_FULL" into a sentence (messages desk.e.*, then acad.e.*). */
export function rpcError(t: T, error: { message: string; details?: string | null }): string {
  // Older functions answer in lower case words instead of a code.
  const code = /insufficient_privilege|authority required/i.test(error.message) ? "NOT_AUTHORIZED"
    : /self[-_ ](approval|review)[-_ ]?forbidden|SEPARATION_OF_DUTIES|sod_violation/i.test(error.message) ? "SELF_APPROVAL_DENIED"
    : /invalid (\w+ )?transition|transition_not_allowed/i.test(error.message) ? "WRONG_STEP"
    : error.message.match(/\b[A-Z][A-Z]+(?:_[A-Z]+)+\b/)?.[0];
  if (code) {
    const key = `desk.e.${code}` as MessageKey;
    const text = t(key, { msg: error.details?.split("/").pop() ?? "" });
    if (text !== key) return text;
    const acadKey = `acad.e.${code}` as MessageKey;
    const acadText = t(acadKey);
    if (acadText !== acadKey) return acadText;
  }
  return t("desk.e.GENERIC", { msg: code ?? error.message.slice(0, 120) });
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type ActionResult = { ok?: string; error?: string };
