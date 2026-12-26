import "server-only";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import type { MessageKey, Vars } from "@/i18n/config";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

type T = (key: MessageKey, vars?: Vars) => string;
type DbError = { message: string; details?: string | null };

/** Message sections of the newer areas; each may have an "e" group for the database's error codes. */
const ERROR_SECTIONS = ["pt", "ln", "rpt", "pub"];

/** A database error in words: the area's own text first, then the shared desk texts. */
export function errorText(t: T, error: DbError): string {
  const code = error.message.match(/\b[A-Z][A-Z]+(?:_[A-Z]+)+\b/)?.[0];
  for (const section of code ? ERROR_SECTIONS : []) {
    const key = `${section}.e.${code}`;
    const text = t(key as MessageKey);
    if (text !== key) return text;
  }
  return rpcError(t, error);
}

/** Calls a database function as the signed-in user. The function itself checks who may call it. */
export async function rpc<R>(fn: string, args?: Record<string, unknown>): Promise<{ data: R | null; error: string | null }> {
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc(fn, args);
  return error ? { data: null, error: errorText(t, error) } : { data: data as R, error: null };
}

/** For server actions: call, refresh the page, answer the form. */
export async function act(fn: string, args: Record<string, unknown>, path: string, done: MessageKey = "desk.saved"): Promise<ActionResult> {
  const { error } = await rpc(fn, args);
  if (error) return { error };
  revalidatePath(path, "layout");
  return { ok: (await getT()).t(done) };
}

export const field = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** The named text fields of a form as one object. */
export const fields = (f: FormData, names: string[]) => Object.fromEntries(names.map((n) => [n, field(f, n)]));
