"use server";
import { markingActions } from "@/lib/ops/marking";
import { runRpc, type RpcAction } from "@/lib/ops/run";

const table: Record<string, RpcAction> = markingActions;

/** Every staff form of the marking, practical, level and certificate pages goes through here. */
export async function ops(name: string, form: FormData) {
  return runRpc(Object.hasOwn(table, name) ? table[name] : undefined, form);
}
