"use server";
import { revalidatePath } from "next/cache";
import { CHECKIN_ROLES, requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { RULE_FIELDS, type RuleKind } from "./shared";

async function call(fn: string, args: Record<string, unknown>): Promise<ActionResult> {
  await requireRole(CHECKIN_ROLES);
  const { t } = await getT();
  const { error } = await (await createUserClient()).rpc(fn, args);
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/quy-dinh-thi");
  return { ok: t("desk.saved") };
}

export async function saveRuleAction(f: FormData): Promise<ActionResult> {
  const kind = String(f.get("kind")) as RuleKind;
  const value: Record<string, number | boolean> = {};
  for (const [k, type] of Object.entries(RULE_FIELDS[kind] ?? {})) {
    if (type === "bool") value[k] = f.get(k) === "on";
    else if (String(f.get(k) ?? "") !== "") value[k] = Number(f.get(k));
  }
  return call("app_exam_rule_save", { p_kind: kind, p_value: value, p_note: String(f.get("note") ?? "") });
}
export async function activateRuleAction(f: FormData): Promise<ActionResult> {
  return call("app_exam_rule_activate", { p_id: String(f.get("id")), p_active: f.get("on") === "1" });
}
