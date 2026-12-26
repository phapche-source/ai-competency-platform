export const SCHEDULE_ROLES = ["EXAM_OPS", "PRODUCT_OWNER", "TECH_LEAD"];

export type Room = { id: string; name: string; capacity: number };
export type Shift = {
  shift_key: string; shift_name: string; start_time: string; end_time: string; checkin_time: string | null;
  capacity: number; is_active: boolean; is_proposed: boolean;
};
export type ScheduleCenter = { id: string; code: string; name: string; is_active: boolean; rooms: Room[]; shifts: Shift[] };
export type ScheduleSlot = {
  id: string; code: string; center_id: string; room_id: string | null; program_code: string; exam_date: string; shift_name: string | null;
  start_time: string; end_time: string; checkin_time: string | null; capacity: number; held: number; confirmed: number; is_open: boolean; deadline: string | null;
};
export type Schedule = {
  centers: ScheduleCenter[]; slots: ScheduleSlot[]; closures: { center_id: string; date: string; reason: string | null }[];
};
