"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { addDays, vnToday, type BookingCard } from "@/lib/booking/types";
import { sendBookingCancelled, sendBookingMoved } from "@/lib/email/booking-emails";
import type { SendResult } from "@/lib/email/resend";
import { getT } from "@/i18n/server";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import type { Schedule } from "../ca-thi/shared";
import { REG_EDIT, type FreeSlot } from "./shared";

/** Sessions with free seats in the next 60 days, at every venue. */
export async function freeSlotsAction(): Promise<{ slots: FreeSlot[]; error?: string }> {
  await requireRole(REG_EDIT);
  const { t } = await getT();
  const supabase = await createUserClient();
  const today = vnToday();
  const { data, error } = await supabase.rpc("app_schedule_month", { p_from: today, p_to: addDays(today, 60), p_center_id: null });
  if (error) return { slots: [], error: rpcError(t, error) };
  const s = data as Schedule;
  const centers = new Map(s.centers.map((c) => [c.id, c]));
  const closed = new Set(s.closures.map((c) => `${c.center_id}:${c.date}`));
  return {
    slots: s.slots
      .filter((x) => x.is_open && x.capacity > x.held + x.confirmed && centers.get(x.center_id)?.is_active && !closed.has(`${x.center_id}:${x.exam_date}`))
      .map((x) => ({ id: x.id, center: centers.get(x.center_id)!.name, date: x.exam_date, start: x.start_time, end: x.end_time, left: x.capacity - x.held - x.confirmed, program: x.program_code })),
  };
}

const testAddress = (email: string) => /\.invalid$/i.test(email);

export async function moveBookingAction(f: FormData): Promise<ActionResult> {
  await requireRole(REG_EDIT);
  const { t } = await getT();
  const booking = String(f.get("booking_id") ?? ""), slot = String(f.get("slot_id") ?? "");
  if (!UUID.test(booking) || !UUID.test(slot)) return { error: t("desk.e.MISSING_REQUIRED_FIELDS") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_booking_move", {
    p_booking_id: booking, p_slot_id: slot, p_reason: String(f.get("reason") ?? "").trim(), p_by_aivac: f.get("by_aivac") === "on",
  });
  if (error) return { error: rpcError(t, error) };
  const card = data as BookingCard & { move_fee_vnd: number; old_date: string; old_time: string | null };
  revalidatePath("/quan-tri/dang-ky");
  if (testAddress(card.email)) return { ok: t("reg.moved") };
  return mailed(await sendBookingMoved(card, { old_date: card.old_date, old_time: card.old_time, fee_vnd: card.move_fee_vnd }), t("reg.movedMail", { email: card.email }));
}

export async function cancelBookingAction(f: FormData): Promise<ActionResult> {
  await requireRole(REG_EDIT);
  const { t } = await getT();
  const booking = String(f.get("booking_id") ?? "");
  if (!UUID.test(booking)) return { error: t("desk.e.BOOKING_NOT_FOUND") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_booking_cancel", {
    p_booking_id: booking, p_reason: String(f.get("reason") ?? "").trim(), p_by_aivac: f.get("by_aivac") === "on",
  });
  if (error) return { error: rpcError(t, error) };
  const card = data as BookingCard & { refund_vnd: number };
  revalidatePath("/quan-tri/dang-ky");
  if (testAddress(card.email)) return { ok: t("reg.cancelOk") };
  return mailed(await sendBookingCancelled(card, { paid: card.payment_status === "PAID", refund_vnd: card.refund_vnd }), t("reg.cancelMail", { email: card.email }));
}

async function mailed(r: SendResult, ok: string): Promise<ActionResult> {
  if (r.status === "SENT") return { ok };
  return { ok: (await getT()).t("reg.noMail", { msg: r.error ?? r.status }) };
}
