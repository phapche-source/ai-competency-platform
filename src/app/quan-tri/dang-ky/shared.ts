import type { BookingCard } from "@/lib/booking/types";

export const REG_VIEW = ["EXAM_OPS", "PRODUCT_OWNER", "FINANCE"];
export const REG_EDIT = ["EXAM_OPS", "PRODUCT_OWNER"];

export type BookingRow = BookingCard & {
  working_days: number; moves: number; refund_due: number | null;
  events: { at: string; action: string; by: string | null; note: string | null }[];
};
export type FreeSlot = { id: string; center: string; date: string; start: string; end: string; left: number; program: string };
