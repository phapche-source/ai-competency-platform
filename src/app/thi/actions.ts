"use server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { ExamError, saveAnswer, startTheory, submitTheory, type ExamAnswer } from "@/lib/exam/theory";
import { POPULATION_CODES } from "@/lib/framework";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function startAction(_prev: { error?: string } | undefined, form: FormData) {
  const user = await getSessionUser();
  if (!user) redirect("/dang-nhap?next=/thi");
  const population = String(form.get("population") ?? "");
  if (!(POPULATION_CODES as readonly string[]).includes(population)) return { error: "Vui lòng chọn khung đối tượng." };
  if (form.get("agree") !== "on") return { error: "Vui lòng xác nhận đã đọc quy chế thi." };
  let sessionId: string;
  try {
    sessionId = (await startTheory(population)).session_id;
  } catch (e) {
    return { error: e instanceof ExamError ? e.message : "Không bắt đầu được bài thi." };
  }
  redirect(`/thi/${sessionId}`);
}

function validAnswer(a: unknown): a is ExamAnswer | null {
  if (a === null) return true;
  if (typeof a !== "object") return false;
  const o = a as Record<string, unknown>;
  if (Array.isArray(o.selected)) return o.selected.length <= 10 && o.selected.every((k) => typeof k === "string" && /^[A-Z0-9]{1,3}$/.test(k));
  if (Array.isArray(o.statements))
    return o.statements.length <= 20 && o.statements.every((s) => s && typeof s === "object" && typeof (s as { value: unknown }).value === "boolean");
  return false;
}

export async function saveAction(sessionId: string, itemId: string, answer: ExamAnswer | null, flagged: boolean) {
  if (!UUID.test(sessionId) || !UUID.test(itemId)) return { ok: false, error: "Tham số không hợp lệ." };
  if (!validAnswer(answer)) return { ok: false, error: "Đáp án không hợp lệ." };
  try {
    await saveAnswer(sessionId, itemId, answer, flagged);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, error: e instanceof ExamError ? e.message : "Không lưu được." };
  }
}

export async function submitAction(sessionId: string) {
  if (!UUID.test(sessionId)) return { error: "Tham số không hợp lệ." };
  try {
    await submitTheory(sessionId);
  } catch (e) {
    return { error: e instanceof ExamError ? e.message : "Không nộp được bài." };
  }
  redirect(`/thi/${sessionId}/ket-qua`);
}
