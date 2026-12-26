import ExcelJS from "exceljs";
import JSZip from "jszip";
import { NextResponse, type NextRequest } from "next/server";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { readRpc } from "@/lib/admin-rpc";
import { COLUMNS, ITEM_TYPES, readContent, toRow, type BankItem } from "@/lib/bank/content";
import { toManifest, toQti } from "@/lib/bank/qti";
import { UUID } from "@/lib/rpc-error";

type Package = { mark: string; who: string; format: string; code: string; items: (Omit<BankItem, "stem" | "options" | "key"> & { stem: unknown; options: unknown; key?: unknown; rationale?: unknown })[] };
/** Spreadsheet programs run text that starts with one of these as a formula. */
const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

async function sheet(rows: Record<string, string>[], mark: string) {
  const book = new ExcelJS.Workbook(), ws = book.addWorksheet("items", { views: [{ state: "frozen", ySplit: 2 }], headerFooter: { oddFooter: mark } });
  ws.addRow([mark]).font = { color: { argb: "FFB91C1C" }, bold: true };
  ws.addRow([...COLUMNS]).font = { bold: true };
  for (const r of rows) ws.addRow(COLUMNS.map((c) => r[c] ?? ""));
  COLUMNS.forEach((c, i) => { ws.getColumn(i + 1).width = /stem|rationale/.test(c) ? 60 : /_vi|_en/.test(c) ? 30 : 14; });
  return Buffer.from(await book.xlsx.writeBuffer());
}

export async function GET(req: NextRequest) {
  await requireRole(STAFF_ROLES);
  const q = req.nextUrl.searchParams;
  const send = (body: Buffer | string, type: string, name: string) => new NextResponse(typeof body === "string" ? body : new Uint8Array(body), { headers: { "content-type": type, "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
  if (q.get("mau")) {
    const row = { code: "", f: "F2", c: "D1.1", l: "1", d: "EASY", type: ITEM_TYPES[0], stem_vi: "Nội dung câu hỏi", A_vi: "Phương án A", B_vi: "Phương án B", C_vi: "Phương án C", D_vi: "Phương án D", key: "B", rationale_vi: "Vì sao B đúng" };
    return send(await sheet([row], `AIVAC · ${ITEM_TYPES.join(", ")}`), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "mau-nhap-cau-hoi.xlsx");
  }
  const id = q.get("id") ?? "";
  if (!UUID.test(id)) return new NextResponse("Not found", { status: 404 });
  const { data, error } = await readRpc<Package>("app_export_fetch", { p_id: id });
  if (error !== undefined) return new NextResponse(error, { status: 403, headers: { "content-type": "text/plain; charset=utf-8" } });
  const items: BankItem[] = data.items.map((i) => ({ ...i, ...readContent(i) })), mark = `${data.mark} · ${data.who} · ${new Date().toISOString()} · CONFIDENTIAL`;
  if (data.format === "XLSX") return send(await sheet(items.map(toRow), mark), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `${data.mark}.xlsx`);
  if (data.format === "CSV") {
    const line = (v: string[]) => v.map((x) => `"${safe(x).replace(/"/g, '""')}"`).join(",");
    return send(`\ufeff${[line([mark]), line([...COLUMNS]), ...items.map(toRow).map((r) => line(COLUMNS.map((c) => r[c] ?? "")))].join("\r\n")}`, "text/csv; charset=utf-8", `${data.mark}.csv`);
  }
  if (data.format === "JSON") return send(JSON.stringify({ watermark: mark, items }, null, 1), "application/json", `${data.mark}.json`);
  const zip = new JSZip(), files = items.map((i) => ({ id: i.code, href: `items/${i.code.replace(/[^A-Za-z0-9_.-]/g, "_")}.xml` }));
  items.forEach((i, n) => zip.file(files[n].href, toQti(i).replace("<qti-assessment-item", `<!-- ${mark.replace(/--/g, "—")} -->\n<qti-assessment-item`)));
  zip.file("imsmanifest.xml", toManifest(files));
  zip.file("aivac-metadata.json", JSON.stringify(Object.fromEntries(items.map((i) => [i.code, { f: i.f, c: i.c, l: i.l, d: i.d, stem_en: i.stem.en }]))));
  return send(await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }), "application/zip", `${data.mark}.zip`);
}
