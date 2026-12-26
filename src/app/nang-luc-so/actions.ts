"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { sandboxReply, type SandboxTurn } from "@/lib/ai/sandbox";
import { loadRoom, nlsError, PROGRAM_CODES } from "@/lib/nls/api";
import type { Room } from "@/lib/nls/types";
import { UUID, type ActionResult } from "@/lib/rpc-error";

export async function startAction(form: FormData): Promise<ActionResult> {
  if (!(await getSessionUser())) redirect("/dang-nhap?next=/nang-luc-so");
  const event = String(form.get("event") ?? "");
  const program = String(form.get("program") ?? "");
  const text = (k: string) => String(form.get(k) ?? "").slice(0, 20) || null;
  if (event ? !UUID.test(event) : !PROGRAM_CODES.includes(program)) return { error: (await getT()).t("exam.errParam") };
  let id: string;
  try {
    id = await examCall<string>("ap_start", {
      p_program: program || null, p_kind: event ? null : "DIAGNOSTIC", p_branch: text("branch"), p_base: text("base"), p_event: event || null,
    });
  } catch (e) {
    return { error: await nlsError(e) };
  }
  redirect(`/nang-luc-so/${id}`);
}

async function begin(rpc: string, sessionId: string): Promise<{ session?: Room; error?: string }> {
  if (!UUID.test(sessionId)) return { error: (await getT()).t("exam.errParam") };
  try {
    await examCall(rpc, { p_session: sessionId });
    return { session: await loadRoom(sessionId) };
  } catch (e) {
    return { error: await nlsError(e) };
  }
}
export async function beginTheoryAction(sessionId: string) { return begin("ap_begin", sessionId); }
export async function beginPracticalAction(sessionId: string) { return begin("ap_practical_begin", sessionId); }

export async function mockVneidAction(): Promise<ActionResult> {
  try {
    await examCall("ap_vneid_mock_link", {});
  } catch (e) {
    return { error: await nlsError(e) };
  }
  revalidatePath("/nang-luc-so");
  return { ok: (await getT()).t("nl.vneidLinked") };
}

/** One question to the exam's assistant. The database stores the question first and decides whether AI is allowed in this task. */
export async function askAiAction(taskId: string, prompt: string): Promise<{ text?: string; left?: number; error?: string }> {
  const { t } = await getT();
  if (!UUID.test(taskId) || typeof prompt !== "string" || !prompt.trim() || prompt.length > 6000) return { error: t("exam.errParam") };
  if (!process.env.ANTHROPIC_API_KEY) return { error: t("prac.sbError") };
  let asked: { log: number; left: number; history: { prompt: string; reply: string }[] };
  try {
    asked = await examCall("ap_ai_ask", { p_task: taskId, p_prompt: prompt });
  } catch (e) {
    return { error: await nlsError(e) };
  }
  const answer = (reply: string | null, model: string | null, error: string | null) =>
    examCall("ap_ai_answer", { p_secret: process.env.EMAIL_WORKER_SECRET ?? "", p_log: asked.log, p_reply: reply, p_model: model, p_error: error });
  const turns: SandboxTurn[] = asked.history.flatMap((h) => [{ role: "user" as const, content: h.prompt }, { role: "assistant" as const, content: h.reply }]);
  try {
    const r = await sandboxReply([...turns, { role: "user", content: prompt }]);
    // Shown only once it is on record: raters must see everything the candidate saw.
    await answer(r.text, r.model, null);
    return { text: r.text, left: asked.left };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("[nls ai]", message);
    await answer(null, null, message).catch(() => {});
    return { error: t("prac.sbError") };
  }
}
