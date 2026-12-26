import "server-only";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

export const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const orNull = (f: FormData, k: string) => text(f, k) || null;
/** The whole form as a plain object, ready to send as jsonb. */
export const payload = (f: FormData) => Object.fromEntries([...f.keys()].filter((k) => !k.startsWith("$")).map((k) => [k, text(f, k)]));

/** Calls one database function as the signed-in person. The function itself checks the role. */
export async function callRpc(fn: string, args: Record<string, unknown>, path: string, ok: MessageKey = "desk.saved"): Promise<ActionResult> {
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: rpcError(t, error) };
  revalidatePath(path, "layout");
  return { ok: t(ok) };
}

/** Reads one database function for a page; the error text is ready to show. */
export async function readRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<{ data: T; error?: undefined } | { data?: undefined; error: string }> {
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc(fn, args);
  return error ? { error: rpcError(t, error) } : { data: data as T };
}
