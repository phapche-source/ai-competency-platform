import "server-only";
import { examCall } from "@/lib/exam/theory";
import { KINDS, type Kind } from "@/lib/nls/types";
import { pickProgram } from "../data";
import type { Report } from "../shared";

export const GROUPS = ["school", "grade", "stage", "branch", "province"] as const;
export type ReportQuery = { ct?: string; nhom?: string; loai?: string; dv?: string };

export async function loadReport(q: ReportQuery) {
  const { programs, program } = await pickProgram(q.ct);
  const group = GROUPS.find((g) => g === q.nhom) ?? "branch";
  const kind: Kind = KINDS.find((k) => k === q.loai) ?? "DIAGNOSTIC";
  const report = await examCall<Report>("ap_report", { p_program: program.code, p_group: group, p_kind: kind, p_org: q.dv || null });
  const strands = [...new Map((program.topics ?? []).map((x) => [x.strand, x.strand_vi])).entries()].filter(([s]) => report.rows.some((r) => r.domains?.[s] != null));
  return { programs, program, group, kind, report, strands };
}
