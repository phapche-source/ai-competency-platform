"use server";
import { getSessionUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { loadPractical } from "@/lib/exam/practical";
import { examCall } from "@/lib/exam/theory";
import { sandboxAllowed, type RoomState } from "@/lib/exam/room";
import { sandboxReply, type SandboxTurn } from "@/lib/ai/sandbox";
import { createUserClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CALLS = 40;
const calls = new Map<string, number>(); // per session, per server instance

function validHistory(x: unknown): x is SandboxTurn[] {
  return Array.isArray(x) && x.length > 0 && x.length <= 30 && x.every((m) =>
    m && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.length > 0 && m.content.length <= 8000)
    && x[x.length - 1].role === "user";
}

export async function sandboxAction(sessionId: string, history: unknown): Promise<{ ok: true; text: string; left: number } | { ok: false; error: string }> {
  const { t } = await getT();
  const user = await getSessionUser();
  if (!user || !UUID.test(sessionId) || !validHistory(history)) return { ok: false, error: t("exam.errParam") };
  let s;
  try { s = await loadPractical(sessionId); } catch { s = null; }
  if (!s || s.submission?.submitted_at || new Date(s.deadline).getTime() < Date.now()) return { ok: false, error: t("prac.sbClosed") };
  const room = await examCall<RoomState>("app_room_state", { p_session: sessionId }).catch(() => null);
  if (!room || room.paused_at || !sandboxAllowed(room.rules.ai_tools)) return { ok: false, error: t("live.aiOff") };
  const used = calls.get(sessionId) ?? 0;
  if (used >= MAX_CALLS) return { ok: false, error: t("prac.sbLimit", { n: MAX_CALLS }) };
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, error: t("prac.sbError") };
  calls.set(sessionId, used + 1);
  try {
    const r = await sandboxReply(history);
    // Server-side trace for raters and the exam board (the candidate cannot edit this one).
    const supabase = await createUserClient();
    const prompt = history[history.length - 1].content;
    await supabase.rpc("app_proctor_log", {
      p_session_id: sessionId, p_event_type: "PROCTOR_NOTE", p_severity: "info",
      p_detail: { kind: "AI_SANDBOX", n: used + 1, prompt: prompt.slice(0, 2000), reply: r.text.slice(0, 2000), model: r.model },
    }).then(() => undefined, () => undefined);
    return { ok: true, text: r.text, left: MAX_CALLS - used - 1 };
  } catch (e) {
    calls.set(sessionId, used);
    // The reason (credit, limits, outage) is for the organizers, not for a candidate in the middle of an exam.
    console.error("[sandbox]", e instanceof Error ? e.message : e);
    return { ok: false, error: t("prac.sbError") };
  }
}
