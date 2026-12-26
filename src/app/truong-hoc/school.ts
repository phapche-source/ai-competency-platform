"use server";
import { runRpc, type RpcAction } from "@/lib/ops/run";
import { schoolActions } from "@/lib/ops/school";

const table: Record<string, RpcAction> = schoolActions;

export async function school(name: string, form: FormData) {
  return runRpc(Object.hasOwn(table, name) ? table[name] : undefined, form);
}
