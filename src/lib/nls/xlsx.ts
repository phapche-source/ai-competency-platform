import "server-only";
import ExcelJS from "exceljs";
import { isoDate, plain, text } from "@/lib/partner/roster-xlsx";

type Column = { key: string; header: string; names: string[]; required?: boolean };
type Row = Record<string, string> & { row: string };

/** Reads the first sheet by its header names, in any column order. */
async function readTable(data: ArrayBuffer, columns: Column[]): Promise<{ rows: Row[]; missing: string[] }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const ws = wb.worksheets[0];
  let at = new Map<string, number>(), headerRow = 0;
  for (let r = 1; ws && r <= Math.min(15, ws.rowCount); r++) {
    const found = new Map<string, number>();
    ws.getRow(r).eachCell((c, i) => {
      const h = plain(text(c.value));
      const col = columns.find((x) => plain(x.header) === h || x.names.includes(h));
      if (col && !found.has(col.key)) found.set(col.key, i);
    });
    if (found.size > at.size) { at = found; headerRow = r; }
  }
  const missing = columns.filter((c) => c.required && !at.has(c.key)).map((c) => c.header);
  const rows: Row[] = [];
  for (let r = headerRow + 1; !missing.length && ws && r <= ws.rowCount; r++) {
    const row: Row = { row: String(r) };
    for (const [key, i] of at) row[key] = text(ws.getRow(r).getCell(i).value);
    if (Object.entries(row).some(([k, v]) => k !== "row" && v)) rows.push(row);
  }
  return { rows, missing };
}

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const ITEM_COLUMNS: Column[] = [
  { key: "topic", header: "Mã năng lực", names: ["nang luc", "competency"], required: true }, { key: "level", header: "Mức", names: ["bac", "level"], required: true },
  { key: "branch", header: "Đối tượng", names: ["branch"] }, { key: "difficulty", header: "Độ khó", names: ["difficulty"], required: true }, { key: "type", header: "Dạng câu", names: ["loai cau", "type"], required: true },
  { key: "stem", header: "Câu hỏi", names: ["noi dung", "question"], required: true },
  ...LETTERS.map((l) => ({ key: l, header: `Phương án ${l}`, names: [`option ${l.toLowerCase()}`, l.toLowerCase()], required: l < "C" })),
  { key: "answer", header: "Đáp án", names: ["key", "answer"], required: true }, { key: "rationale", header: "Giải thích", names: ["rationale"], required: true }, { key: "source", header: "Nguồn", names: ["source"], required: true },
];
const DIFFICULTY: Record<string, string> = { de: "EASY", easy: "EASY", "trung binh": "MEDIUM", tb: "MEDIUM", medium: "MEDIUM", kho: "HARD", hard: "HARD" };
const TYPE: Record<string, string> = { "mot dap an": "mcq", mcq: "mcq", "nhieu dap an": "multi_select", multi_select: "multi_select", "dung sai": "true_false", "dung, sai": "true_false", true_false: "true_false" };

/** "A, C" to ["A","C"]; for true/false "A Đ, B S" to { A: true, B: false }. Anything unclear is left for the database check to report. */
function answerKey(type: string | undefined, raw: string): unknown {
  if (type !== "true_false") return [...new Set(raw.toUpperCase().split(/[^A-Z]+/).filter(Boolean))].sort();
  const pairs = raw.split(/[,;\n]+/).map((x) => plain(x).match(/^([a-f])\s*[=.)-]?\s*(d|dung|t|true|s|sai|f|false)$/));
  if (pairs.some((m) => !m)) return null;
  return Object.fromEntries(pairs.map((m) => [m![1].toUpperCase(), /^(d|t)/.test(m![2])]));
}

export type ItemRow = { row: number; topic: string; level: string; branch: string | null; difficulty: string; type: string; stem: string; options: { key: string; text: string }[]; key: unknown; rationale: string; source: string };

export async function parseItems(data: ArrayBuffer): Promise<{ rows: ItemRow[]; missing: string[] }> {
  const { rows, missing } = await readTable(data, ITEM_COLUMNS);
  return {
    missing,
    rows: rows.map((r) => {
      const type = TYPE[plain(r.type ?? "")];
      return {
        row: Number(r.row), topic: r.topic ?? "", level: (r.level ?? "").toUpperCase(), branch: r.branch?.toUpperCase() || null, difficulty: DIFFICULTY[plain(r.difficulty ?? "")] ?? "", type: type ?? "",
        stem: r.stem ?? "", options: LETTERS.filter((l) => r[l]).map((l) => ({ key: l, text: r[l] })), key: answerKey(type, r.answer ?? ""), rationale: r.rationale ?? "", source: r.source ?? "",
      };
    }),
  };
}

const ROSTER_COLUMNS: Column[] = [
  { key: "full_name", header: "Họ và tên", names: ["ho ten", "full name"], required: true }, { key: "email", header: "Email", names: ["thu dien tu"], required: true }, { key: "dob", header: "Ngày sinh", names: ["date of birth", "dob"], required: true },
  { key: "external_id", header: "Mã định danh của trường", names: ["ma hoc sinh", "ma giao vien", "ma dinh danh", "id"] }, { key: "school", header: "Trường", names: ["ten truong", "school"] }, { key: "grade", header: "Khối lớp", names: ["khoi", "lop khoi", "grade"] },
  { key: "class", header: "Lớp", names: ["ten lop", "class"] }, { key: "branch", header: "Đối tượng", names: ["branch"] }, { key: "base", header: "Cấp học quản lý", names: ["base"] }, { key: "guardian", header: "Phụ huynh đồng ý", names: ["guardian consent"] },
];

export async function parseDigitalRoster(data: ArrayBuffer) {
  const { rows, missing } = await readTable(data, ROSTER_COLUMNS);
  return {
    missing,
    rows: rows.map((r) => ({
      row: Number(r.row), full_name: r.full_name?.slice(0, 120) ?? "", email: r.email ?? "", dob: isoDate(r.dob ?? ""), external_id: r.external_id ?? "", school: r.school ?? "", grade: r.grade ?? "", class: r.class ?? "",
      branch: r.branch ?? "", base: r.base ?? "", guardian_consent: ["co", "x", "yes", "true", "1", "dong y"].includes(plain(r.guardian ?? "")),
    })),
  };
}

async function book(name: string, rows: (string | number)[][], notes: string[] = []): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(name);
  rows.forEach((r) => ws.addRow(r));
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => { c.width = 24; });
  if (notes.length) {
    const help = wb.addWorksheet("Hướng dẫn");
    notes.forEach((n) => help.addRow([n]));
    help.getColumn(1).width = 110;
  }
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}

export const itemTemplate = () => book("Câu hỏi", [ITEM_COLUMNS.map((c) => c.header)], [
  "Mã năng lực: ghi đúng mã trong khung, ví dụ 1.1 hoặc NH-1.1 (người học), GV-1.1 (giáo viên), QL.1.1 (năng lực riêng của cán bộ quản lý).",
  "Mức: B1 đến B8 với chương trình người học; CB, TT, NC với chương trình giáo viên.",
  "Đối tượng: để trống nếu dùng chung. Nếu riêng, ghi mã đối tượng: L1-3, L4-5, L6-7, L8-9, L10-12, KHAC hoặc MN, PT, GDTX, CBQL.",
  "Độ khó: Dễ, Trung bình, Khó. Dạng câu: Một đáp án (đủ 4 phương án), Nhiều đáp án, Đúng sai.",
  "Đáp án: A, hoặc A, C. Với Đúng sai ghi từng ý: A Đ, B S, C Đ.",
  "Nguồn: tài liệu làm căn cứ cho đáp án. Bắt buộc.",
]);

export const rosterTemplate = () => book("Danh sách", [ROSTER_COLUMNS.map((c) => c.header)], [
  "Email phải đúng email người thi dùng để đăng nhập. Ngày sinh ghi dạng 15/09/2010.",
  "Học sinh: ghi Khối lớp từ 1 đến 12, hệ thống tự chọn bài theo khối. Người học khác: để trống Khối lớp.",
  "Giáo viên: ghi Đối tượng MN, PT hoặc GDTX. Cán bộ quản lý: ghi Đối tượng CBQL và Cấp học quản lý MN, PT hoặc GDTX.",
  "Thi cấp chứng nhận: người dưới 18 tuổi phải có Phụ huynh đồng ý = Có.",
]);

export const reportBook = (rows: (string | number)[][]) => book("Báo cáo", rows);
