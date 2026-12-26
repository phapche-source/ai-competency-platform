"use server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { openTheory } from "@/lib/exam/open-session";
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
    const text = (k: string) => String(form.get(k) ?? "").trim().slice(0, 160);
    sessionId = (await startTheory({
      population, mode: form.get("mode") === "OFFICIAL" ? "OFFICIAL" : "TRIAL", round: text("round") || null, accessCode: text("access_code") || null,
      guardian: form.get("guardian_consent") === "on" ? { name: text("guardian_name"), relation: text("guardian_relation"), phone: text("guardian_phone"), consent: true } : null,
    })).session_id;
  } catch (e) {
    return { error: await examErrorText(e, "exam.errStart") };
  }
  redirect(`/thi/${sessionId}`);
}

/** Starts the clock and hands the paper over in the same answer, so the questions never wait for a second request. */
export async function beginAction(sessionId: string) {
  if (!UUID.test(sessionId)) return { error: (await getT()).t("exam.errParam") };
  try {
    await beginTheory(sessionId);
    return { session: await openTheory(sessionId) };
  } catch (e) {
    return { error: await examErrorText(e, "exam.errStart") };
  }
}
