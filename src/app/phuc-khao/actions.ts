"use server";
import { appealActions } from "@/lib/ops/appeals";
import { runRpc, type RpcAction } from "@/lib/ops/run";

/** Every appeal and incident form; `name` picks the entry in lib/ops/appeals.ts. */
export async function appealAction(name: string, f: FormData) {
  return runRpc((appealActions as Record<string, RpcAction>)[name], f);
}
