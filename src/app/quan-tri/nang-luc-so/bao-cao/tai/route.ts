import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { reportBook } from "@/lib/nls/xlsx";
import { REPORT_VIEW } from "../../shared";
import { loadReport } from "../report";

export async function GET(req: NextRequest) {
  await requireRole(REPORT_VIEW);
  const { t } = await getT();
  const { report, group, program, strands } = await loadReport(Object.fromEntries(req.nextUrl.searchParams));
  const levels = [...(program.levels ?? []).map((l) => l.code), "-"].filter((l) => report.rows.some((r) => r.levels[l]));
  const head = [t(`nlm.g.${group}` as MessageKey), t("nlm.count"), t("nlm.avgTheory"), t("nlm.avgPractical"), ...levels.map((l) => (l === "-" ? t("nlm.noLevel") : l)), ...strands.map(([, v]) => `${v} (%)`)];
  const rows = report.rows.map((r) => [r.group === "?" ? t("nlm.unknown") : r.group, r.n, r.theory ?? "", r.practical ?? "", ...levels.map((l) => r.levels[l] ?? 0), ...strands.map(([s]) => r.domains?.[s] ?? "")]);
  return new Response(await reportBook([head, ...rows]), {
    headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="bao-cao-${program.code}.xlsx"`, "cache-control": "private, no-store" },
  });
}
