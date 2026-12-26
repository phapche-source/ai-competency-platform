import "server-only";
import { cache } from "react";
import { examCall } from "@/lib/exam/theory";
import type { AdminProgram } from "./shared";

export const loadPrograms = cache(() => examCall<{ vneid: string; programs: AdminProgram[] }>("ap_admin_programs", {}));
/** The digital-competency programme named in the address, or the first one. */
export async function pickProgram(code: string | undefined) {
  const programs = (await loadPrograms()).programs.filter((p) => p.engine === "DCA");
  return { programs, program: programs.find((p) => p.code === code) ?? programs[0] };
}
