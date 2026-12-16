"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS = new Set(["requested", "scheduled", "held", "no_show"]);

export async function setDefenseAction(sessionId: string, seq: number, scheduledAt: string, meetingUrl: string, status: string) {
  await requireRole(["EXAM_OPS", "EXAM_BOARD"]);
  const { t } = await getT();
  const at = scheduledAt ? new Date(scheduledAt) : null;
  const url = meetingUrl.trim();
  if (!UUID.test(sessionId) || !Number.isInteger(seq) || seq < 1 || !STATUS.has(status) || (at && Number.isNaN(at.getTime()))
    || (url && (!/^https:\/\/[^\s]+$/.test(url) || url.length > 500)) || (status === "scheduled" && (!at || !url)))
    return { error: t("adm.dfNeed") };
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("app_defense_set", {
    p_session_id: sessionId, p_seq: seq, p_scheduled_at: at?.toISOString() ?? null, p_meeting_url: url || null, p_status: status, p_recording_path: null,
  });
  if (error) return { error: error.message };
  revalidatePath("/quan-tri/bao-ve");
  return { ok: true };
}
