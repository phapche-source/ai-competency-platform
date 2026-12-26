import type { MessageKey, Vars } from "@/i18n/config";

type T = (key: MessageKey, vars?: Vars) => string;

/** Turns a database error such as "SESSION_FULL" into a sentence (messages desk.e.*). */
export function rpcError(t: T, error: { message: string; details?: string | null }): string {
  const code = error.message.match(/\b[A-Z][A-Z]+(?:_[A-Z]+)+\b/)?.[0];
  if (code) {
    for (const section of ["desk.e", "wk.e"]) {
      const key = `${section}.${code}` as MessageKey;
      const text = t(key, { msg: error.details?.split("/").pop() ?? "" });
      if (text !== key) return text;
    }
  }
  return t("desk.e.GENERIC", { msg: code ?? error.message.slice(0, 120) });
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** `refreshed`: the action also sent the page again, so the form can check that it arrived. */
export type ActionResult = { ok?: string; error?: string; refreshed?: boolean };
