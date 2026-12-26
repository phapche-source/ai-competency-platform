export const SUMMARY_ROLES = ["PRODUCT_OWNER", "EXAM_BOARD", "PSYCHOMETRIC_LEAD", "EXAM_OPS"];
export const POPULATIONS = ["F1", "F2", "F3", "F4", "F5", "F6"];
export const LEVELS = ["L1", "L2", "L3", "L4", "L5"];
export const STATES = ["pending", "third", "pass", "fail", "critical", "none"];
export type SummaryQuery = { pop?: string; state?: string; level?: string; q?: string; p?: string };
export function cleanQuery(sp: SummaryQuery): SummaryQuery {
  return {
    pop: POPULATIONS.includes(sp.pop ?? "") ? sp.pop : undefined,
    state: STATES.includes(sp.state ?? "") ? sp.state : undefined,
    level: LEVELS.includes(sp.level ?? "") ? sp.level : undefined,
    q: sp.q?.slice(0, 80) || undefined,
  };
}
