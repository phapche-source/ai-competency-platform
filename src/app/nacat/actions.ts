"use server";
import { revalidatePath } from "next/cache";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { CALLS, type Call } from "@/lib/nacat/types";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

/** Runs one NACAT-O function as the signed-in person. Rights and stages are checked by the function itself. */
export async function runNacat(fn: Call, args: Record<string, unknown>): Promise<ActionResult & { data?: unknown }> {
  const { t } = await getT();
  if (!CALLS.includes(fn) || typeof args !== "object" || !args) return { error: t("nacat.e.BAD_PARAM") };
  if (!(await getSessionUser())) return { error: t("desk.e.NOT_AUTHORIZED") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc(`nacato_${fn}`, args);
  if (error) {
    const key = `nacat.e.${error.message}` as MessageKey;
    const text = t(key, { msg: error.details ?? "" });
    if (text === key) console.error(`[nacat ${fn}] ${error.code} ${error.message}`);
    // 22*/23*: a value the table refuses (bad date, unknown option)
    return { error: text !== key ? text : /^2[23]/.test(error.code) ? t("nacat.e.BAD_PARAM") : rpcError(t, error) };
  }
  revalidatePath("/nacat", "layout");
  const answer = fn === "rate" && data === "WAITING" ? t("nacat.waitOthers") : fn === "rate" && data === "DISAGREE" ? t("nacat.disagree") : fn === "answer_save" ? t("nacat.finalScore", { n: data as number })
    : fn === "sign" ? t(data === "CONCLUDED" ? "nacat.publishedOk" : "nacat.signedFirst") : t("desk.saved");
  return { ok: answer, data };
}
