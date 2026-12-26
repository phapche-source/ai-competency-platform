import "server-only";
import { revalidatePath } from "next/cache";
import { getSessionUser, requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { BadField } from "./fields";

export type RpcAction = {
  /** Staff roles allowed to press the button; null = any signed-in person (the database checks ownership). */
  roles: string[] | null;
  fn: string;
  args: (f: FormData) => Record<string, unknown>;
  ok?: MessageKey;
  paths: string[];
};

/** Runs one database function from a form. The database checks the caller's right again. */
export async function runRpc(a: RpcAction | undefined, f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  if (!a) return { error: t("adm.err.BAD_PARAM") };
  if (a.roles) await requireRole(a.roles);
  else if (!(await getSessionUser())) return { error: t("exam.errors.NOT_AUTHENTICATED") };
  let args: Record<string, unknown>;
  try { args = a.args(f); } catch (e) {
    if (e instanceof BadField) return { error: t("wk.badField") };
    throw e;
  }
  const supabase = await createUserClient();
  const { error } = await supabase.rpc(a.fn, args);
  if (error) return { error: rpcError(t, error) };
  for (const p of a.paths) revalidatePath(p, "page");
  return { ok: t(a.ok ?? "desk.saved"), refreshed: true };
}
