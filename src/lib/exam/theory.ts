import "server-only";
import { createUserClient } from "@/lib/supabase/server";

/**
 * Candidate theory-exam API. Every call runs under the candidate's own session;
 * the RPCs (owned by the DB workstream) check that the caller owns the session
 * and never return answer keys or rationales.
 */

export type LocalText = { en?: string; vi?: string } | string;
export type ExamOption = { key: string; text: LocalText };
export type ExamAnswer =
  | { selected: string[] }
  | { statements: { id: string | number; value: boolean }[] };
export type ExamItem = {
  position: number;
  item_id: string;
  item_type?: string | null;
  stem: { en?: string; vi?: string; exhibit_en?: string; exhibit_vi?: string } | string;
  options: ExamOption[];
  answer: ExamAnswer | null;
  is_flagged: boolean;
};
export type ExamSession = {
  session_id: string;
  status: string;
  population: string;
  started_at: string;
  deadline: string;
  submitted_at: string | null;
  test_only?: boolean;
  items: ExamItem[];
};
export type TheoryResult = {
  session_id: string;
  population: string;
  submitted_at: string | null;
  raw_score: number;
  max_score: number;
  scaled_score?: number | null;
  eligible?: boolean;
  selectable_levels?: string[] | null;
  test_only?: boolean;
  by_domain: Record<string, { correct: number; total: number }> | null;
  max_practical_level: string | null;
  band_code: string | null;
};

export function textOf(t: LocalText | undefined | null, lang: "vi" | "en" = "vi"): string {
  if (!t) return "";
  if (typeof t === "string") return t;
  return (lang === "vi" ? t.vi || t.en : t.en || t.vi) ?? "";
}

const CODES: Record<string, string> = {
  NOT_AUTHENTICATED: "Vui lòng đăng nhập lại.",
  UNKNOWN_POPULATION: "Khung đối tượng không hợp lệ.",
  NO_THEORY_BLUEPRINT: "Khung này chưa có ma trận đề lý thuyết.",
  NO_APPROVED_FORM: "Chưa có đề thi đã niêm phong cho khung này. Hội đồng thi đang chuẩn bị đề.",
  NOT_FOUND: "Không tìm thấy bài thi.",
  SESSION_CLOSED: "Bài thi đã kết thúc.",
  TIME_UP: "Đã hết giờ làm bài.",
  ITEM_NOT_IN_SESSION: "Câu hỏi không thuộc bài thi này.",
  BAD_ANSWER_FORMAT: "Định dạng câu trả lời không hợp lệ.",
  UNKNOWN_OPTION: "Lựa chọn không hợp lệ.",
};

function friendly(message: string): string {
  for (const [code, vi] of Object.entries(CODES)) if (message.includes(code)) return vi;
  if (/does not exist|could not find the function/i.test(message))
    return "Chức năng thi đang được hoàn thiện ở phía cơ sở dữ liệu. Vui lòng quay lại sau.";
  if (/no (approved|sealed) form|NO_FORM/i.test(message))
    return "Chưa có đề thi đã được phê duyệt cho khung này.";
  if (/deadline|time.?up|expired/i.test(message)) return "Đã hết giờ làm bài.";
  if (/submitted/i.test(message)) return "Bài thi đã được nộp.";
  if (/not.*own|forbidden|permission/i.test(message)) return "Bạn không có quyền với bài thi này.";
  return "Có lỗi xảy ra: " + message;
}

export class ExamError extends Error {}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new ExamError(friendly(error.message));
  return data as T;
}

export const startTheory = (population: string) =>
  call<{ session_id: string; duration_minutes: number; started_at: string; deadline: string; item_count: number }>(
    "app_theory_start", { p_population: population });

export const loadSession = (sessionId: string) =>
  call<ExamSession>("app_theory_session", { p_session_id: sessionId });

export const saveAnswer = (sessionId: string, itemId: string, answer: ExamAnswer | null, flagged: boolean) =>
  call<null>("app_theory_save", { p_session_id: sessionId, p_item_id: itemId, p_answer: answer, p_flagged: flagged });

export const submitTheory = (sessionId: string) =>
  call<TheoryResult>("app_theory_submit", { p_session_id: sessionId });

export const myTheoryResults = () => call<TheoryResult[]>("app_my_theory_results", {});
