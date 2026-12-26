/** Proctoring event types recorded in proctor_events (DB migration app_04). */
export const PROCTOR_EVENTS = {
  TAB_SWITCH: "warning",
  FULLSCREEN_EXIT: "warning",
  COPY: "warning",
  PASTE: "warning",
  DEVTOOLS_OPEN: "warning",
  SECOND_DISPLAY: "warning",
  NO_FACE: "warning",
  MULTI_FACE: "critical",
  FACE_MISMATCH: "critical",
  GAZE_AWAY: "info",
  VOICE_DETECTED: "warning",
  AUDIO_ANOMALY: "warning",
  KEYBOARD_SHORTCUT: "info",
  PERIPHERAL_DETECTED: "warning",
  CAMERA_OFF: "critical",
  MIC_OFF: "warning",
  SNAPSHOT_FAILED: "info",
  IDLE_TIMEOUT: "info",
  NETWORK_DROP: "info",
  OBJECT_DETECTED: "warning",
} as const;

export type ProctorEventType = keyof typeof PROCTOR_EVENTS;
export type Severity = (typeof PROCTOR_EVENTS)[ProctorEventType];
export type SnapshotKind = "checkin" | "periodic" | "event";

export function isProctorEvent(x: unknown): x is ProctorEventType {
  return typeof x === "string" && x in PROCTOR_EVENTS;
}
