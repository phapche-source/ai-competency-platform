export const FW_EDIT = ["FRAMEWORK_OWNER", "PRODUCT_OWNER"];
export const FW_AUTHOR = ["FRAMEWORK_OWNER", "ITEM_AUTHOR", "PRODUCT_OWNER"];
export const FS = ["F1", "F2", "F3", "F4", "F5", "F6"];
export const LEVELS = [1, 2, 3, 4, 5];

export type Outcome = {
  id: string; code: string; f: string; stage: string | null; grade: number | null; domain: string; competency: string; level: number | null; statement: string; status: string; version: number;
  level_review: string | null; review_step: string | null; proposed_level: number | null; reviewed_level: number | null; review_note: string | null; reviewer: string | null; mine: boolean;
  parts: { subject: string | null; action: string | null; context: string | null; quality: string | null; evidence: string | null }; risk: string | null; claims: number; items: number;
};
export type Cell = { c: string; l: number; n: number; ok: number; practical?: number };
export type Matrix = {
  staff: boolean; outcomes: Cell[]; items: Cell[] | null; tasks: { d: string; l: string; n: number }[] | null; rubrics: { d: string | null; c: string | null; n: number }[] | null; modules: { c: string; n: number }[] | null;
  gaps: { gap_id: string; domain_id: string; gap_type: string; gap_reason: string; severity: string; status: string; action_required: string; resolution_note: string | null }[] | null;
  grades: { code: string; c: string; l: number | null; text: string; status: string }[] | null;
};
export type Snapshot = Record<string, unknown>;
export type Change = { path: string; before: string | null; after: string | null };

const flat = (v: unknown, path: string, out: Map<string, string>) => {
  if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) flat(x, path ? `${path} › ${k}` : k, out);
  else if (v !== null && v !== undefined && v !== "") out.set(path, String(v));
};
/** Every value added, removed or changed between two saved versions of a framework. */
export function diffSnapshots(a: Snapshot | null, b: Snapshot | null): Change[] {
  const x = new Map<string, string>(), y = new Map<string, string>();
  flat(a, "", x); flat(b, "", y);
  return [...new Set([...x.keys(), ...y.keys()])].filter((k) => x.get(k) !== y.get(k)).sort()
    .map((k) => ({ path: k, before: x.get(k) ?? null, after: y.get(k) ?? null }));
}
