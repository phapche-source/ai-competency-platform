"use server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { beginTheory, startTheory } from "@/lib/exam/theory";
import { POPULATION_CODES } from "@/lib/framework";
import { examErrorText, getT } from "@/i18n/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function startAction(_prev: { error?: string } | undefined, form: FormData) {
  let user;
  try {
    user = await getSessionUser();
  } catch (e) {
    return { error: await examErrorText(e, "exam.errStart") };
  }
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
