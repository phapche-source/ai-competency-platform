import "server-only";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

/** Body of a simple admin action: check the role, call one database function, refresh the page. The database checks the role again. */
export async function rpcAction(roles: string[], path: string, fn: string, args: Record<string, unknown>): Promise<ActionResult> {
  await requireRole(roles);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: rpcError(t, error) };
  revalidatePath(path, "layout");
  return { ok: t("sx.saved") };
}

/** Reads a text field: trimmed, cut to a length, null when empty. */
export const field = (form: FormData, name: string, max = 500) => String(form.get(name) ?? "").trim().slice(0, max) || null;
