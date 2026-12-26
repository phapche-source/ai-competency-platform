"use server";
import { CHECKIN_ROLES, requireRole } from "@/lib/auth";
import { callRpc, orNull, text } from "@/lib/admin-rpc";
import type { ActionResult } from "@/lib/rpc-error";

export async function decideSupportAction(f: FormData): Promise<ActionResult> {
  await requireRole(CHECKIN_ROLES);
  const on = (k: string) => f.get(k) === "on";
  return callRpc("app_accommodation_decide", {
    p_id: text(f, "id"), p_approve: text(f, "yes") === "1", p_note: orNull(f, "note"), p_until: orNull(f, "until"),
    p_granted: { extra_percent: Number(text(f, "extra_percent")) || null, large_text: on("large_text"), read_aloud: on("read_aloud"), captions: on("captions"), venue_note: text(f, "venue_note") },
  }, "/quan-tri/ho-tro-thi");
}
