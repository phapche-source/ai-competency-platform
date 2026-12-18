/**
 * Parser for the USAII/AIVAC V-THRIVE question-bank workbooks
 * (e.g. "F6 Theory Merged V1.1.xlsx", "F6_L2_Practical_Assessment V1.1.xlsx").
 *
 * A sheet is read when one of its first 10 rows starts with "Q ID" or "Q No.".
 * Sheets without that header (e.g. AI-assisted task descriptions) are reported
 * as skipped; tasks are imported separately into practical_tasks.
 *
 * Pure function of the workbook bytes, so it can run in a server action or a test script.
 */
import ExcelJS from "exceljs";

export type ItemKind =
  | "THEORY_MCQ"
  | "PRACTICAL_TOOL_MCQ"
  | "PRACTICAL_SCENARIO_MCQ"
  | "PRACTICAL_OUTPUT_MCQ"
  | "PRACTICAL_FILL_UP";

export type ParsedItem = {
  sheet: string;
  row: number;
  itemCode: string;
  sourceId: string;
  kind: ItemKind;
  itemType: "mcq" | "fill_blank";
  domain: string;          // D1..D8
  competency: string;      // D1.1..D8.3
  level: number;           // 1..5
  difficulty: "EASY" | "MEDIUM" | "HARD";
  stem: string;
  exhibit: string | null;
  options: { key: string; text: string }[];
  correct: string[];
  accepted: string[];
};

export type ParseIssue = { sheet: string; row: number; message: string };
export type ParseResult = {
  items: ParsedItem[];
  errors: ParseIssue[];
  skippedSheets: string[];
};

export type ParseContext = {
  population: string;              // F1..F6
  /** "THEORY" or the practical level the file belongs to, e.g. "L2". */
  stage: "THEORY" | "L1" | "L2" | "L3" | "L4" | "L5";
};

const HEADER_START = new Set(["q id", "q no.", "q no"]);
const DIFFICULTY: Record<string, ParsedItem["difficulty"]> = { easy: "EASY", medium: "MEDIUM", hard: "HARD" };

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("").trim();
    if ("text" in v && typeof v.text === "string") return v.text.trim();
    if ("result" in v) return String(v.result ?? "").trim();
    if (v instanceof Date) return v.toISOString();
  }
  return String(v).trim();
}

function kindForSheet(title: string, stage: ParseContext["stage"]): ItemKind {
  if (stage === "THEORY") return "THEORY_MCQ";
  const t = title.toLowerCase();
  if (t.includes("fill")) return "PRACTICAL_FILL_UP";
  if (t.includes("output")) return "PRACTICAL_OUTPUT_MCQ";
  if (t.includes("tool")) return "PRACTICAL_TOOL_MCQ";
  return "PRACTICAL_SCENARIO_MCQ";
}

/** "1.1 Concepts and Evolution" -> "D1.1"; "D4 4.1 ..." -> "D4.1" */
export function competencyCode(raw: string): string | null {
  const m = raw.match(/(\d)\.(\d)/);
  return m ? `D${m[1]}.${m[2]}` : null;
}

export async function parseVthriveWorkbook(data: ArrayBuffer, ctx: ParseContext): Promise<ParseResult> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const items: ParsedItem[] = [];
  const errors: ParseIssue[] = [];
  const skippedSheets: string[] = [];
  const seen = new Set<string>();

  wb.eachSheet((ws) => {
    let headerRow = 0;
    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
      if (HEADER_START.has(cellText(ws.getRow(r).getCell(1).value).toLowerCase())) { headerRow = r; break; }
    }
    if (!headerRow) { skippedSheets.push(ws.name); return; }

    const col: Record<string, number> = {};
    ws.getRow(headerRow).eachCell((c, i) => {
      const h = cellText(c.value).toLowerCase();
      if (h === "q id" || h.startsWith("q no")) col.id = i;
      else if (h === "difficulty") col.difficulty = i;
      else if (h === "level") col.level = i;
      else if (h === "domain") col.domain = i;
      else if (h === "competency" || h === "core competency") col.competency = i;
      else if (h.startsWith("exhibit")) col.exhibit = i;
      else if (h.startsWith("question")) col.question = i;
      else if (/^option [a-f]$/.test(h)) col[`opt_${h.slice(-1).toUpperCase()}`] = i;
      else if (h === "correct answer") col.correct = i;
      else if (h.startsWith("accepted answers")) col.accepted = i;
    });

    const kind = kindForSheet(ws.name, ctx.stage);
    for (let r = headerRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const get = (k: string) => (col[k] ? cellText(row.getCell(col[k]).value) : "");
      const sourceId = get("id");
      if (!sourceId) continue;
      const fail = (message: string) => errors.push({ sheet: ws.name, row: r, message: `${sourceId}: ${message}` });

      const competency = competencyCode(get("competency"));
      const domain = get("domain").match(/^D[1-8]$/)?.[0] ?? competency?.slice(0, 2) ?? sourceId.match(/^D[1-8]/)?.[0];
      if (!competency) { fail("không đọc được mã năng lực (cột Competency)"); continue; }
      if (domain !== competency.slice(0, 2)) { fail(`miền ${domain} không khớp năng lực ${competency}`); continue; }

      const levelRaw = ctx.stage === "THEORY" ? get("level") : ctx.stage;
      const level = Number(levelRaw.replace(/^L/i, ""));
      if (!(level >= 1 && level <= 5)) { fail(`cấp độ không hợp lệ: "${levelRaw}"`); continue; }

      const difficulty = DIFFICULTY[get("difficulty").toLowerCase()];
      if (!difficulty) { fail(`độ khó không hợp lệ: "${get("difficulty")}"`); continue; }

      const stem = get("question");
      if (!stem) { fail("thiếu nội dung câu hỏi"); continue; }

      const options = ["A", "B", "C", "D", "E", "F"]
        .filter((k) => col[`opt_${k}`] && get(`opt_${k}`))
        .map((k) => ({ key: k, text: get(`opt_${k}`) }));
      const correctRaw = get("correct");
      const isFill = kind === "PRACTICAL_FILL_UP";
      let correct: string[];
      if (isFill) {
        correct = correctRaw ? [correctRaw] : [];
        if (!correct.length) { fail("thiếu đáp án"); continue; }
      } else {
        if (options.length < 2) { fail("cần ít nhất 2 phương án"); continue; }
        correct = correctRaw.toUpperCase().split(/[,;\s]+/).filter(Boolean);
        if (!correct.length || correct.some((k) => !options.find((o) => o.key === k))) {
          fail(`đáp án "${correctRaw}" không trùng phương án nào`); continue;
        }
      }

      const prefix = ctx.stage === "THEORY" ? "TH" : ctx.stage;
      const itemCode = `VT-${ctx.population}-${prefix}-${sourceId}`.toUpperCase().replace(/\s+/g, "");
      if (seen.has(itemCode)) { fail(`mã câu bị trùng trong file (${itemCode})`); continue; }
      seen.add(itemCode);

      items.push({
        sheet: ws.name, row: r, itemCode, sourceId, kind,
        itemType: isFill ? "fill_blank" : "mcq",
        domain, competency, level, difficulty, stem,
        exhibit: get("exhibit") || null,
        options, correct,
        accepted: get("accepted").split(";").map((s) => s.trim()).filter(Boolean),
      });
    }
  });

  return { items, errors, skippedSheets };
}

/** Counts by difficulty and level, to compare with the blueprint (42/50/38; L1 50, L2–L5 20). */
export function summarize(items: ParsedItem[]) {
  const byDifficulty: Record<string, number> = {};
  const byLevel: Record<string, number> = {};
  const byDomain: Record<string, number> = {};
  for (const it of items) {
    byDifficulty[it.difficulty] = (byDifficulty[it.difficulty] ?? 0) + 1;
    byLevel[`L${it.level}`] = (byLevel[`L${it.level}`] ?? 0) + 1;
    byDomain[it.domain] = (byDomain[it.domain] ?? 0) + 1;
  }
  return { total: items.length, byDifficulty, byLevel, byDomain };
}
