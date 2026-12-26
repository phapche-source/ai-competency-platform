"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { SCHEDULE_ROLES } from "./shared";

async function call(fn: string, args: Record<string, unknown>): Promise<ActionResult> {
  await requireRole(SCHEDULE_ROLES);
  const { t } = await getT();
  const supabase = await createUserClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/ca-thi");
  return { ok: t("desk.saved") };
}

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function saveSlotAction(f: FormData) {
  return call("app_slot_save", {
    p_payload: {
      id: text(f, "id"), center_id: text(f, "center_id"), room_id: text(f, "room_id"), program_code: text(f, "program_code"),
      exam_date: text(f, "exam_date"), shift_name: text(f, "shift_name"), start_time: text(f, "start_time"), end_time: text(f, "end_time"),
      checkin_time: text(f, "checkin_time"), capacity: text(f, "capacity"), is_open: f.get("is_open") === "on",
    },
  });
}

export async function setClosureAction(f: FormData) {
  return call("aivac_admin_set_closure", {
    p_center_id: text(f, "center_id"), p_date: text(f, "date"), p_closed: text(f, "closed") === "1", p_reason: text(f, "reason") || null,
  });
}

export async function saveShiftAction(f: FormData): Promise<ActionResult> {
  if (!UUID.test(text(f, "center_id"))) return { error: (await getT()).t("desk.e.CENTER_NOT_FOUND") };
  return call("aivac_admin_save_shift", {
    p_payload: {
      center_id: text(f, "center_id"), shift_key: text(f, "shift_key"), shift_name: text(f, "shift_name"), start_time: text(f, "start_time"),
      end_time: text(f, "end_time"), checkin_time: text(f, "checkin_time"), capacity: text(f, "capacity"),
      is_active: f.get("is_active") === "on", is_proposed: f.get("is_proposed") === "on",
    },
  });
}
