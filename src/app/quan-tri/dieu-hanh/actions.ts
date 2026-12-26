"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { VENUE_VIEW } from "./shared";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const idOrNull = (v: string) => (UUID.test(v) ? v : null);

/** The database checks the caller's role and that the session is not closed; this only passes the request on. */
async function call<T = unknown>(slot: string, fn: string, args: Record<string, unknown>): Promise<ActionResult & { data?: T }> {
  await requireRole(VENUE_VIEW);
  const { t } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { error: rpcError(t, error) };
  revalidatePath(`/quan-tri/dieu-hanh/${slot}`);
  return { ok: t("desk.saved"), data: data as T };
}

export async function saveSettingsAction(f: FormData): Promise<ActionResult> {
  const mode = text(f, "ai_mode");
  return call(text(f, "slot"), "app_slot_settings_save", {
    p_slot: text(f, "slot"),
    p_payload: {
      parts: text(f, "parts"), late_minutes: text(f, "late_minutes"), resources: text(f, "resources"), instructions: text(f, "instructions"),
      ai_tools: mode === "none" ? [] : mode === "list" ? text(f, "ai_tools").split("\n").map((x) => x.trim()).filter(Boolean) : null,
    },
  });
}
export async function saveFormsAction(f: FormData): Promise<ActionResult> {
  return call(text(f, "slot"), "app_slot_forms_save", { p_slot: text(f, "slot"), p_forms: f.getAll("forms").map(String).filter((x) => UUID.test(x)) });
}
export async function assignStaffAction(f: FormData): Promise<ActionResult> {
  return call(text(f, "slot"), "app_staff_assign", { p_slot: text(f, "slot"), p_round: null, p_user: idOrNull(text(f, "user")), p_duty: text(f, "duty"), p_room: idOrNull(text(f, "room")) });
}
export async function removeStaffAction(f: FormData): Promise<ActionResult> {
  return call(text(f, "slot"), "app_staff_unassign", { p_id: text(f, "id") });
}
export async function seatAllAction(f: FormData): Promise<ActionResult> {
  const r = await call<{ assigned: number; left: number }>(text(f, "slot"), "app_slot_seat_all", { p_slot: text(f, "slot"), p_reset: text(f, "reset") === "1" });
  if (!r.data) return r;
  return { ok: (await getT()).t("eo.seatDone", { n: r.data.assigned, m: r.data.left }) };
}
export async function setSeatAction(f: FormData): Promise<ActionResult> {
  const n = Number(text(f, "seat"));
  return call(text(f, "slot"), "app_slot_seat_set", { p_person: text(f, "person"), p_room: idOrNull(text(f, "room")), p_seat: n > 0 ? n : null });
}
export async function machineAction(f: FormData): Promise<ActionResult> {
  return call(text(f, "slot"), "app_room_seat_status", { p_room: idOrNull(text(f, "room")), p_seat: Number(text(f, "seat")) || 0, p_usable: text(f, "usable") === "1", p_note: text(f, "note") || null });
}
export async function attendanceAction(f: FormData): Promise<ActionResult> {
  return call(text(f, "slot"), "app_attendance_set", { p_person: text(f, "person"), p_action: text(f, "what"), p_note: text(f, "note") || null });
}
export async function allAbsentAction(f: FormData): Promise<ActionResult> {
  const r = await call<number>(text(f, "slot"), "app_slot_mark_absent", { p_slot: text(f, "slot") });
  return r.error ? r : { ok: (await getT()).t("eo.allAbsentDone", { n: r.data ?? 0 }) };
}
export async function practicalCheckinAction(f: FormData): Promise<ActionResult> {
  return call(text(f, "slot"), "app_practical_checkin", { p_id: text(f, "person"), p_decision: text(f, "what"), p_note: text(f, "note") || null });
}
export async function closeSlotAction(f: FormData): Promise<ActionResult> {
  return call(text(f, "slot"), "app_slot_close", { p_slot: text(f, "slot"), p_note: text(f, "note") || null });
}
export async function reopenSlotAction(f: FormData): Promise<ActionResult> {
  return call(text(f, "slot"), "app_slot_reopen", { p_slot: text(f, "slot"), p_reason: text(f, "note") });
}
