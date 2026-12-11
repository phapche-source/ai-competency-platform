"use server";
import { requireRole, BANK_EDITORS } from "@/lib/auth";
import { parseVthriveWorkbook, summarize, type ParseIssue } from "@/lib/import/vthrive-xlsx";
import { commitItems, type CommitResult } from "@/lib/bank/commit";
import { POPULATION_CODES } from "@/lib/framework";

export type ImportState = {
  mode?: "preview" | "commit";
  error?: string;
  summary?: ReturnType<typeof summarize>;
  errors?: ParseIssue[];
  skippedSheets?: string[];
  sample?: { itemCode: string; competency: string; level: number; difficulty: string; stem: string }[];
  result?: CommitResult;
};

const STAGES = ["THEORY", "L1", "L2", "L3", "L4", "L5"] as const;
const MAX_BYTES = 10 * 1024 * 1024;

export async function importAction(_prev: ImportState | undefined, form: FormData): Promise<ImportState> {
  const user = await requireRole(BANK_EDITORS);
  const mode = form.get("intent") === "commit" ? "commit" : "preview";
  const population = String(form.get("population"));
  const stage = String(form.get("stage")) as (typeof STAGES)[number];
  const file = form.get("file");

  if (!POPULATION_CODES.includes(population as never)) return { error: "Chọn khung đối tượng F1–F6." };
  if (!STAGES.includes(stage)) return { error: "Chọn loại đề: lý thuyết hoặc thực hành L1–L5." };
  if (!(file instanceof File) || file.size === 0) return { error: "Chọn tệp Excel (.xlsx)." };
  if (file.size > MAX_BYTES) return { error: "Tệp lớn hơn 10 MB." };

  let parsed;
  try {
    parsed = await parseVthriveWorkbook(await file.arrayBuffer(), { population, stage });
  } catch {
    return { error: "Không đọc được tệp. Hãy chắc chắn đây là tệp .xlsx." };
  }

  const base: ImportState = {
    mode,
    summary: summarize(parsed.items),
    errors: parsed.errors,
    skippedSheets: parsed.skippedSheets,
    sample: parsed.items.slice(0, 5).map((i) => ({ itemCode: i.itemCode, competency: i.competency, level: i.level, difficulty: i.difficulty, stem: i.stem })),
  };
  if (mode === "preview") return base;
  if (parsed.errors.length) return { ...base, mode: "preview", error: "Tệp còn lỗi, chưa nhập. Sửa các dòng lỗi rồi thử lại." };

  const result = await commitItems(parsed.items, population, user.id, file.name);
  return { ...base, result };
}
