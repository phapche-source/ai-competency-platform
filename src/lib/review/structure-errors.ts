import type { MessageKey, Vars } from "@/i18n/config";

/** Turns the database's structure error codes (["option_empty:A", ...]) into one readable list. Null if the message has none. */
export function structureErrors(t: (key: MessageKey, vars?: Vars) => string, message: string): string | null {
  const list = message.match(/(?:item|mcq)_structure_invalid: (\[.*\])/)?.[1];
  if (!list) return null;
  const names = (JSON.parse(list) as string[]).map((c) => {
    const [code, which] = c.split(":");
    const key = `ops.s.${code}` as MessageKey;
    const s = t(key);
    return `${s === key ? code : s}${which ? ` (${which})` : ""}`;
  });
  return t("ops.itInvalid", { list: names.join(", ") });
}
