export const VENUE_VIEW = ["EXAM_OPS", "PRODUCT_OWNER", "EXAM_BOARD", "PROCTOR", "LAB_INSTRUCTOR"];

export type DaySlot = {
  id: string; code: string; center: string; room: string | null; shift: string; start: string; end: string; capacity: number;
  people: number; checked_in: number; absent: number; seated: number; staff: number; closed_at: string | null;
};
export type Person = {
  id: string; kind: "THEORY" | "PRACTICAL"; name: string; code: string | null; dob: string | null; framework: string | null; room_id: string | null; room: string | null; seat_no: number | null;
  identity: "PENDING" | "MANUAL_VERIFIED" | "MANUAL_REJECTED" | "ESCALATED"; checked_in_at: string | null; attendance: "PRESENT" | "LATE" | "ABSENT" | null; note: string | null; late_admitted_at: string | null;
  support_note: string | null; session_id: string | null; session_code: string | null; session_status: "scheduled" | "checked_in" | "in_progress" | "submitted" | "expired" | null;
};
export const REPORT_KEYS = ["registered", "checked_in", "present", "late", "absent", "unmarked", "started", "submitted", "in_progress", "unpaid", "alerts_critical", "alerts_warning", "incidents", "incidents_open"] as const;
export type Report = Record<(typeof REPORT_KEYS)[number], number> & { checked_in_not_started: string[]; absent_codes: string[]; forms: { code: string; papers: number }[] };
export const DUTIES = ["LEAD", "PROCTOR", "EXAMINER", "LAB_INSTRUCTOR"] as const;
export type BoardRoom = { id: string; name: string; computers: number; capacity: number; broken: { seat_no: number; note: string | null }[] };
export type Board = {
  slot: { id: string; code: string; center: string; room_id: string | null; room: string | null; date: string; shift: string; start: string; end: string; checkin: string | null; capacity: number };
  can_edit: boolean; late_minutes: number | null;
  settings: { parts: "BOTH" | "THEORY" | "PRACTICAL"; late_minutes: number | null; ai_tools: string[] | null; resources: string | null; instructions: string | null; closed_at: string | null; closed_by: string | null; close_note: string | null; close_report: Report | null } | null;
  people: Person[]; rooms: BoardRoom[]; staff: { id: string; user_id: string; name: string; duty: (typeof DUTIES)[number]; room: string | null }[];
  staff_pool: { id: string; name: string }[] | null; forms: { id: string; code: string; framework: string; items: number; assigned: boolean }[] | null; report: Report;
};
