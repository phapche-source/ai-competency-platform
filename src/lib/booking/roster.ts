import "server-only";
import { createUserClient } from "@/lib/supabase/server";
import type { BookingCard } from "./types";

/** app_checkin_search returns at most this many rows. */
const LIMIT = 200;

/**
 * Confirmed bookings on an exam date: all of them, or those matching a candidate code.
 * When a day has more than LIMIT candidates, the search is repeated for longer and longer
 * candidate-code prefixes (TS-2026-000…) until each part fits.
 */
export async function confirmedOn(date: string, code = ""): Promise<BookingCard[]> {
  const supabase = await createUserClient();
  const search = async (q: string): Promise<BookingCard[]> => {
    const { data, error } = await supabase.rpc("app_checkin_search", { p_query: q, p_date: date });
    if (error) throw new Error(error.message);
    const rows = (data as BookingCard[] | null) ?? [];
    if (rows.length < LIMIT || q.length >= "ts-2026-000000".length) return rows;
    const base = q || "ts-20";
    return (await Promise.all([..."0123456789-"].map((ch) => search(base + ch)))).flat();
  };
  const all = new Map((await search(code.toLowerCase())).map((b) => [b.id, b]));
  return [...all.values()].sort((a, b) =>
    a.center_code.localeCompare(b.center_code) || (a.start_time ?? "").localeCompare(b.start_time ?? "") || a.full_name.localeCompare(b.full_name, "vi"));
}
