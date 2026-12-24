"use server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { beginTheory, saveAnswer, startTheory, submitTheory, type ExamAnswer } from "@/lib/exam/theory";
import { POPULATION_CODES } from "@/lib/framework";
import { examErrorText, getT } from "@/i18n/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function startAction(_prev: { error?: string } | undefined, form: FormData) {
  const user = await getSessionUser();
  if (!user) redirect("/dang-nhap?next=/thi");
  const population = String(form.get("population") ?? "");
  if (!(POPULATION_CODES as readonly string[]).includes(population)) return { error: (await getT()).t("exam.errPopulation") };
  if (form.get("agree") !== "on") return { error: (await getT()).t("exam.errAgree") };
  let sessionId: string;
  try {
    sessionId = (await startTheory(population)).session_id;
  } catch (e) {
    return { error: await examErrorText(e, "exam.errStart") };
  }
  redirect(`/thi/${sessionId}`);
}

export async function beginAction(sessionId: string) {
  if (!UUID.test(sessionId)) return { error: (await getT()).t("exam.errParam") };
  try {
    await beginTheory(sessionId);
    return { ok: true as const };
  } catch (e) {
    return { error: await examErrorText(e, "exam.errStart") };
  }
}

function validAnswer(a: unknown): a is ExamAnswer | null {
  if (a === null) return true;
  if (typeof a !== "object") return false;
  const o = a as Record<string, unknown>;
  if (Array.isArray(o.selected)) return o.selected.length <= 10 && o.selected.every((k) => typeof k === "string" && /^[A-Z0-9]{1,3}$/.test(k));
  if (typeof o.text === "string") return o.text.length <= 6000;
  if (Array.isArray(o.statements))
    return o.statements.length <= 20 && o.statements.every((s) => s && typeof s === "object" && typeof (s as { value: unknown }).value === "boolean");
  return false;
}

export async function saveAction(sessionId: string, itemId: string, answer: ExamAnswer | null, flagged: boolean) {
  if (!UUID.test(sessionId) || !UUID.test(itemId)) return { ok: false, error: (await getT()).t("exam.errParam") };
  if (!validAnswer(answer)) return { ok: false, error: (await getT()).t("exam.errAnswer") };
  try {
    await saveAnswer(sessionId, itemId, answer, flagged);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, error: await examErrorText(e, "exam.errSave") };
  }
}

export async function submitAction(sessionId: string) {
  if (!UUID.test(sessionId)) return { error: (await getT()).t("exam.errParam") };
  try {
    await submitTheory(sessionId);
  } catch (e) {
    return { error: await examErrorText(e, "exam.errSubmit") };
  }
  redirect(`/thi/${sessionId}/ket-qua`);
}
