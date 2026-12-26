"use server";
import { getT } from "@/i18n/server";
import { dateLocale } from "@/i18n/config";
import { requireRole } from "@/lib/auth";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

type Check = { ok: boolean; seals: number; events: number; waiting: number; last_hash: string | null; sealed_to: string | null; bad: { n: number; from: string | null; to: string } | null };

/** Recomputes the chain of seals and says whether any old line was changed or removed. */
export async function verifyLogAction(): Promise<ActionResult> {
  await requireRole(["PRODUCT_OWNER", "TECH_LEAD", "DPO"]);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_audit_verify");
  if (error) return { error: rpcError(t, error) };
  const c = data as Check;
  const when = (s: string | null) => (s ? new Date(s).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) : "…");
  if (!c.seals) return { ok: t("sx.logNoSeal", { n: c.waiting }) };
  if (c.ok) return { ok: t("sx.logOk", { events: c.events, seals: c.seals, to: when(c.sealed_to), hash: c.last_hash ?? "" }) };
  return { error: t("sx.logBad", { n: c.bad!.n, from: when(c.bad!.from), to: when(c.bad!.to) }) };
}
