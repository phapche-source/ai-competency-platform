import type { ExamSession } from "@/lib/exam/theory";

/** Digital-competency programmes: DCA-L (Circular 02/2025, learners) and DCA-T (Circular 18/2026, teachers and managers). */
export type Text = { vi: string; en: string };
export type Kind = "DIAGNOSTIC" | "PROGRESS" | "CERTIFICATION";
export const KINDS: Kind[] = ["DIAGNOSTIC", "PROGRESS", "CERTIFICATION"];
export const AI_MODES = ["AI_CLOSED", "AI_PROVIDED", "AI_OPEN", "ARTIFACT"] as const;
export type AiMode = (typeof AI_MODES)[number];
export const DIFFICULTIES = ["EASY", "MEDIUM", "HARD"] as const;
export const ITEM_TYPES = ["mcq", "multi_select", "true_false"] as const;
export const GRADES = Array.from({ length: 12 }, (_, i) => i + 1);

export type Gate = { code: string; min: number };
export type Scoring = { weights: Record<string, number>; theory_max: number; practical_max: number; level_pass: number; gates: Gate[]; provisional?: boolean };
export type Level = { code: string; name: Text; band: Text | null; source?: string | null; url?: string | null };
export type Branch = { code: string; name: Text; level: string | null; needs_base: boolean; source: string | null; url?: string | null; note?: string | null };
export type Topic = { strand: string; strand_vi: string; strand_en?: string; code: string; vi: string; en?: string; checked?: boolean };
export type PublicProgram = {
  code: string; name: Text; prefix: string; status: "DRAFT" | "OPEN" | "CLOSED"; scoring: Scoring; levels: Level[]; branches: Branch[]; topics: Topic[]; descriptors: number;
  framework: { name: string; reference: string; effective: string | null; version: string } | null;
};

export type Home = {
  vneid: { mode: string; link: { mode: string; at: string } | null };
  diagnostic: { program: string; branch: string | null; title: string; minutes: number }[];
  events: { id: string; code: string; name: string; kind: Kind; program: string; starts_at: string; ends_at: string; branch: string; open: boolean }[];
  sessions: { id: string; code: string; program: string; kind: Kind; status: string; branch: string; at: string; event: string | null }[];
  credentials: { code: string; program: string; level: Text & { band?: Text | null }; status: string; issued_at: string }[];
};

export type RoomFile = { path: string; name: string };
export type RoomAnswer = { text: string; links: string; ai_use: string };
export type RoomTask = {
  id: string; position: number; title: string; scenario: string; outputs: string; level: string; ai_mode: AiMode;
  rubric: { title: string; max: number }[]; answer: Partial<RoomAnswer> | null; files: RoomFile[] | null; chat: { prompt: string; reply: string }[];
};
/** The theory part has the same shape as the V-THRIVE paper, so both use one exam screen. */
export type Room = ExamSession & {
  code: string; kind: Kind; program: string; state: "READY" | "THEORY" | "PRACTICAL_READY" | "PRACTICAL" | "MARKING" | "DONE" | "VOID";
  minutes: number; practical_minutes: number; snapshot_seconds: number; practical_started_at: string | null; practical_deadline: string | null; tasks: RoomTask[];
};

export type LevelMark = { level: string; percent: number | null; pass: boolean | null };
export type Result = {
  theory: number; theory_max: number; practical: number | null; practical_max: number | null; total: number | null;
  domains: Record<string, number>; topics: Record<string, number>; levels: LevelMark[]; practical_levels: LevelMark[] | null;
  theory_level: string | null; practical_level: string | null; gates: (Gate & { percent: number | null; pass: boolean })[]; gates_ok: boolean; complete: boolean;
  level: string | null; provisional: boolean;
};
export type ResultView = {
  id: string; code: string; program: string; kind: Kind; state: string; branch: string; base: string | null; at: string; framework: string | null; ready: boolean;
  result: Result | null; credential: string | null;
  learn: { topic: string; percent: number; modules: { code: string; title: Text; hours: number | null }[] }[] | null;
};
