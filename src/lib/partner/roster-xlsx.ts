import "server-only";
import ExcelJS from "exceljs";

/** One candidate row, in the shape aivac_partner_batch_preview expects. */
export type RosterRow = {
  full_name: string; email: string; phone: string; date_of_birth: string;
  parent_consent: boolean; guardian_name: string; guardian_phone: string;
};

export const ROSTER_HEADERS = {
  full_name: "Họ và tên", email: "Email", phone: "Điện thoại", date_of_birth: "Ngày sinh",
  parent_consent: "Phụ huynh đồng ý", guardian_name: "Họ tên phụ huynh", guardian_phone: "Điện thoại phụ huynh",
} as const;
type Key = keyof typeof ROSTER_HEADERS;
const REQUIRED: Key[] = ["full_name", "email", "phone", "date_of_birth"];
const ALIASES: Record<Key, string[]> = {
  full_name: ["ho va ten", "ho ten", "full name", "name"], email: ["email", "thu dien tu"],
  phone: ["dien thoai", "so dien thoai", "sdt", "phone"], date_of_birth: ["ngay sinh", "date of birth", "dob"],
  parent_consent: ["phu huynh dong y", "parent consent"], guardian_name: ["ho ten phu huynh", "ten phu huynh", "parent name"],
  guardian_phone: ["dien thoai phu huynh", "sdt phu huynh", "parent phone"],
};

export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/\(.*?\)/g, "").replace(/[*:]/g, "").replace(/\s+/g, " ").trim();

export function text(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("").trim();
    if ("text" in v) return text(v.text as ExcelJS.CellValue);
    if ("result" in v) return text(v.result as ExcelJS.CellValue);
    return "";
  }
  return String(v).trim();
}

/** dd/mm/yyyy, yyyy-mm-dd or an Excel date to yyyy-mm-dd. Anything else becomes "", which the check reports. */
export function isoDate(s: string): string {
  // A date in a cell formatted as text reads back as Excel's day count (day 25569 is 1970-01-01).
  if (/^\d{4,5}(\.\d+)?$/.test(s) && Number(s) > 3650) return new Date((Math.floor(Number(s)) - 25569) * 86400000).toISOString().slice(0, 10);
  const vn = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const [y, m, d] = vn ? [vn[3], vn[2], vn[1]] : iso ? [iso[1], iso[2], iso[3]] : ["", "", ""];
  if (!y) return "";
  const out = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const t = new Date(`${out}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === out ? out : "";
}

/** Excel drops the leading 0 of a phone number typed as a number. */
const phone = (s: string) => (/^[35789]\d{8}$/.test(s) ? `0${s}` : s);

export async function parseRoster(data: ArrayBuffer): Promise<{ rows: RosterRow[]; missing: string[] }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const ws = wb.worksheets[0];
  if (!ws) return { rows: [], missing: REQUIRED.map((k) => ROSTER_HEADERS[k]) };

  // The header is the row, among the first 15, that names the most known columns.
  let cols = new Map<Key, number>();
  let headerRow = 0;
  for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
    const found = new Map<Key, number>();
    ws.getRow(r).eachCell((c, i) => {
      const h = plain(text(c.value));
      const k = (Object.keys(ALIASES) as Key[]).find((x) => ALIASES[x].includes(h));
      if (k && !found.has(k)) found.set(k, i);
    });
    if (found.size > cols.size) { cols = found; headerRow = r; }
  }
  const missing = REQUIRED.filter((k) => !cols.has(k)).map((k) => ROSTER_HEADERS[k]);
  if (missing.length) return { rows: [], missing };

  const rows: RosterRow[] = [];
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const get = (k: Key) => { const i = cols.get(k); return i ? text(ws.getRow(r).getCell(i).value) : ""; };
    const row: RosterRow = {
      full_name: get("full_name").slice(0, 120), email: get("email").toLowerCase(), phone: phone(get("phone").replace(/[\s.]/g, "")),
      date_of_birth: isoDate(get("date_of_birth")), parent_consent: ["co", "x", "yes", "true", "1", "dong y"].includes(plain(get("parent_consent"))),
      guardian_name: get("guardian_name").slice(0, 120), guardian_phone: phone(get("guardian_phone").replace(/[\s.]/g, "")),
    };
    if (row.full_name || row.email || row.phone) rows.push(row);
  }
  return { rows, missing: [] };
}

export async function rosterTemplate(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Danh sách thí sinh");
  ws.addRow(Object.values(ROSTER_HEADERS));
  ws.addRow(["Nguyễn Văn Mẫu", "thisinh.mau@example.com", "0901234567", "15/09/2010", "Có", "Nguyễn Văn Cha", "0907654321"]);
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => { c.width = 26; });
  // Kept as text so Excel neither drops a leading 0 nor swaps day and month.
  for (const i of [3, 4, 7]) ws.getColumn(i).numFmt = "@";
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}

export async function rosterResponse() {
  return new Response(await rosterTemplate(), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="mau-danh-sach-thi-sinh.xlsx"',
    },
  });
}
