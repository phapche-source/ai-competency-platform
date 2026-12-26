import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import { publicClient } from "@/lib/supabase/public";
import { ttlCache } from "@/lib/ttl-cache";
import { sendBookingConfirmed } from "@/lib/email/booking-emails";
import { bookableDate, type BookingCard, type Center, type Slot } from "./types";

export const notReady = (msg: string) => /does not exist|could not find the function|schema cache/i.test(msg);

/** Open exam slots (next weeks) and active centers, from the existing public RPCs. */
export function loadSchedule(): Promise<{ slots: Slot[]; centers: Center[] }> {
  // Seats may be up to 15 seconds old here; the booking itself counts them again in the database.
  return ttlCache("schedule", 15_000, readSchedule).catch(() => ({ slots: [], centers: [] }));
}

async function readSchedule(): Promise<{ slots: Slot[]; centers: Center[] }> {
  const db = publicClient();
  const [s, c] = await Promise.all([db.rpc("aivac_public_slots"), db.rpc("aivac_public_centers")]);
  if (s.error) throw new Error(s.error.message);
  const slots = ((s.data as Slot[] | null) ?? []).filter((x) => x.remaining > 0 && bookableDate(x.exam_date));
  const centers = ((c.data as Center[] | null) ?? []);
  return { slots, centers };
}

/** What the signed-in candidate pays per framework; empty when unknown, and then the standard fee is shown. */
export async function myExamFees(): Promise<Record<string, number>> {
  const supabase = await createUserClient();
  const { data } = await supabase.rpc("app_my_exam_fees");
  return (data as Record<string, number> | null) ?? {};
}

export async function myBookings(): Promise<BookingCard[] | "not_ready"> {
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_my_bookings");
  if (error) return notReady(error.message) ? "not_ready" : [];
  return (data as BookingCard[] | null) ?? [];
}

/** Signed URL for a private photo ("bucket/path"). */
export async function signedRef(ref: string | null, seconds = 600): Promise<string | null> {
  if (!ref) return null;
  const [bucket, ...rest] = ref.split("/");
  const supabase = await createUserClient();
  const { data } = await supabase.storage.from(bucket).createSignedUrl(rest.join("/"), seconds);
  return data?.signedUrl ?? null;
}

/** Send the congratulations email for an approved booking and record the result (staff session). */
export async function sendConfirmationAsStaff(card: BookingCard) {
  const res = await sendBookingConfirmed(card);
  const supabase = await createUserClient();
  await supabase.rpc("app_booking_email_result", {
    p_booking_id: card.id, p_kind: "CONFIRMED", p_status: res.status, p_message_id: res.id, p_error: res.error,
  });
  return res;
}
