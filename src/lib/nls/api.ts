import "server-only";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { ExamError, examCall } from "@/lib/exam/theory";
import { rpcError } from "@/lib/rpc-error";
import type { PublicProgram, ResultView, Room } from "./types";

export const PROCTOR_RPC = { snapshot: "ap_proctor_snapshot", log: "ap_proctor_log" };
export const PROGRAM_CODES = ["DCA-L", "DCA-T"];

export const publicPrograms = () => examCall<PublicProgram[]>("ap_public_programs", {});
export const loadRoom = (id: string) => examCall<Room>("ap_session", { p_session: id });
export const loadResult = (id: string) => examCall<ResultView>("ap_result", { p_session: id });

/** A database error in the reader's language: this area's own codes first, then the ones shared by the staff pages. */
export async function nlsError(e: unknown): Promise<string> {
  const { t } = await getT();
  const message = e instanceof ExamError ? e.detail : e instanceof Error ? e.message : String((e as { message?: string } | null)?.message ?? e);
  const code = message.match(/\b[A-Z]{2,}(?:_[A-Z]+)+\b/)?.[0];
  if (code) {
    for (const key of [`nl.e.${code}`, `exam.errors.${code}`] as MessageKey[]) {
      const text = t(key);
      if (text !== key) return text;
    }
  }
  if (!code) console.error("[nls]", message);
  return rpcError(t, { message });
}
