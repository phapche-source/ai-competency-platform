import type { MessageKey } from "@/i18n/config";
import type { Support } from "@/app/ho-so/ho-tro/shared";
import { VENUE_VIEW } from "../dieu-hanh/shared";

/** Managers see every exam; proctors and lab instructors only those they are assigned to (checked in the database). */
export const WATCH_VIEW = VENUE_VIEW;

export type Hold = { id: string; kind: "PAUSE" | "EXTEND"; minutes: number | null; reason: string; by: string | null; mine: boolean; at: string };
export type WatchRow = {
  id: string; code: string; name: string | null; population: string; part: "THEORY" | "PRACTICAL"; level: string | null; test_only: boolean; status: string;
  started_at: string | null; submitted_at: string | null; deadline: string | null; paused_at: string | null; extra_minutes: number | null; seat: number | null; room: string | null; last_seen: string | null;
  answered: number; total: number; signal: { critical: number; warning: number; open: number; points: number; level: "LOW" | "MEDIUM" | "HIGH" };
  support: Support; help: { body: string | null; at: string } | null; holds: Hold[] | null; incidents: number;
};
export type LiveData = { now: string; total: number; rows: WatchRow[] };
export type Places = { manager: boolean; slots: { id: string; label: string }[]; rounds: { id: string; label: string }[] };

export type WatchEvent = { id: string; at: string; type: string; severity: "critical" | "warning" | "info"; source: string | null; detail: Record<string, unknown> | null; result: string | null; note: string | null; by: string | null };
export type WatchDetail = WatchRow & {
  manager: boolean; slot_id: string | null; events: WatchEvent[]; photos: number;
  history: { kind: "PAUSE" | "EXTEND"; minutes: number | null; reason: string; status: "REQUESTED" | "ACTIVE" | "DONE" | "REJECTED"; by: string | null; at: string; decided_by: string | null; note: string | null; ended_at: string | null }[];
  messages: { kind: "INFO" | "REMINDER" | "WARNING" | "HELP"; body: string; by: string | null; at: string; seen: boolean }[];
  notes: { body: string; by: string | null; at: string }[];
  cases: { id: string; type: string; status: string; at: string }[];
  files: { path: string; name: string; verdict: string; reasons: string[]; released: boolean; at: string }[];
  views: { by: string | null; reason: string | null; at: string; photos: number }[];
};
export type Behavior = {
  answered: number; median_s: number | null; fast: number; fast_run: number; revised: number; to_right: number; to_wrong: number; longest_s: number | null;
  similar: { code: string; common: number; both_wrong: number; same_wrong: number }[];
};
export type Photos = { reference: string | null; photos: { id: string; at: string; kind: string; path: string; faces: number | null; match: number | null; flagged: boolean; liveness: string | null; url?: string | null }[] };
export type OfflinePackage = {
  id: string; session_id: string; code: string; name: string | null; status: "PENDING" | "ACCEPTED" | "REJECTED"; reason: string; uploaded_at: string; uploaded_by: string | null; mine: boolean;
  summary: { answers: number; late: number; last_at: string | null; deadline: string | null }; decided_by: string | null; note: string | null; result: { applied?: number; skipped?: number } | null;
};

export const INCIDENTS = ["IDENTITY_DOUBT", "EXTERNAL_HELP", "ITEM_LEAK", "DEVICE_VIOLATION", "ANSWER_SIMILARITY", "TIMING_ANOMALY", "TECHNICAL_FAULT", "OTHER"] as const;
export const SEV: Record<string, string> = { critical: "bg-red-100 text-red-800", warning: "bg-amber-100 text-amber-800", info: "bg-slate-100 text-slate-600" };
export const LEVEL: Record<string, string> = { HIGH: "bg-red-100 text-red-800", MEDIUM: "bg-amber-100 text-amber-800", LOW: "bg-slate-100 text-slate-600" };

type T = (k: MessageKey, v?: Record<string, string | number>) => string;
/** Approved support in one line, for the proctor. */
export const supportText = (t: T, s: Support | null | undefined) =>
  !s ? "" : [s.extra_percent && t("live.supExtra", { n: s.extra_percent }), s.large_text && t("live.supText"), s.read_aloud && t("live.supAloud"), s.captions && t("live.supCaptions"), s.venue_note].filter(Boolean).join(", ");
/** Name of an alert; unknown codes are shown as they are. */
export function eventName(t: T, type: string) {
  const k = `proctor.events.${type}` as MessageKey;
  const v = t(k);
  return v === k ? type : v;
}
