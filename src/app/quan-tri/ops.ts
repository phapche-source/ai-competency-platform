"use server";
import { levelActions } from "@/lib/ops/levels";
import { markingActions } from "@/lib/ops/marking";
import { practicalActions } from "@/lib/ops/practical";
import { runRpc, type RpcAction } from "@/lib/ops/run";

const table: Record<string, RpcAction> = { ...markingActions, ...practicalActions, ...levelActions };

/** Every staff form of the marking, practical, level and certificate pages goes through here. */
export async function ops(name: string, form: FormData) {
  return runRpc(Object.hasOwn(table, name) ? table[name] : undefined, form);
}
