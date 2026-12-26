/** Live state of one exam room, asked every few seconds by the browser (DB app_122, app_room_state). */
export type RoomMessage = { id: string; kind: "INFO" | "REMINDER" | "WARNING" | "HELP"; body: string; at: string; seen: boolean };
/** Monitoring limits approved under Admin → Exam rules; missing ones keep the built-in values. */
export type WatchRule = { version?: number; no_face_s?: number; multi_face_s?: number; gaze_s?: number; voice_s?: number; snapshot_min?: number };
export type RoomState = {
  status: string; deadline: string | null; paused_at: string | null; due: Record<string, string> | null; extra_minutes: number;
  support: { extra_percent?: number; large_text?: boolean; read_aloud?: boolean; captions?: boolean };
  rules: { ai_tools?: string[] | null; resources?: string | null; instructions?: string | null };
  watch: WatchRule; biometric: boolean; messages: RoomMessage[];
};
export type EncryptedPaper = { iv: string; data: string };
/** What the browser hands over when the network never came back: every answer with the time it was given. */
export type OfflineWork = {
  items: { id: string; answer: unknown; flagged: boolean; at: string }[];
  tasks: { seq: number; text: string; ai_log: string; at: string }[];
};

/** The built-in assistant is on unless this exam sets its own list: then it must be in the list, by the name AIVAC or Claude. */
export const sandboxAllowed = (tools: string[] | null | undefined) => !tools || tools.some((x) => /aivac|claude|trợ lý/i.test(x));
