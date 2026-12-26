import ExcelJS from "exceljs";
import { type NextRequest } from "next/server";
import { getT } from "@/i18n/server";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";

type Row = { pid: string; framework: string; age_band: string; gender: string; region: string; year: number; score: number; max_score: number; domains: Record<string, { correct?: number; total?: number }> | null; practical_level: string | null; awarded_level: string | null };
const DOMAINS = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"];

/** The database checks the approval and who is asking, removes identities and logs the download. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!UUID.test(id)) return new Response(null, { status: 400 });
  const [{ t }, { data, error }] = await Promise.all([getT(), rpc<{ rows: Row[]; left_out: number }>("app_research_data", { p_id: id })]);
  if (!data) return new Response(error, { status: 403 });
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("data");
  sheet.addRow(["pid", "framework", "age_band", "gender", "region", "year", "score", "max_score", ...DOMAINS.map((d) => `${d}_percent`), "practical_level", "awarded_level"]).font = { bold: true };
  for (const r of data.rows) sheet.addRow([r.pid, r.framework, r.age_band, r.gender, r.region, r.year, r.score, r.max_score, ...DOMAINS.map((d) => { const x = r.domains?.[d]; return x?.total ? Math.round((1000 * (x.correct ?? 0)) / x.total) / 10 : null; }), r.practical_level, r.awarded_level]);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.columns.forEach((c) => { c.width = 14; });
  const about = book.addWorksheet("readme");
  about.addRows([[t("rpt.resLead")], [`${t("rpt.resLeft")}: ${data.left_out}`], ["* = blurred; ? = not given"]]);
  about.getColumn(1).width = 110; about.getColumn(1).alignment = { wrapText: true };
  return new Response(Buffer.from(await book.xlsx.writeBuffer()), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="nghien-cuu-${id.slice(0, 8)}.xlsx"`, "Cache-Control": "private, no-store" } });
}
