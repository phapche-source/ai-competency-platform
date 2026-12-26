/** Lists used by both the pages and the server checks. */
export const LEVELS = ["L1", "L2", "L3", "L4", "L5"] as const;
export const CONFLICT_TYPES = ["SAME_ORG", "RELATIVE", "FINANCIAL", "PRIOR_RELATIONSHIP", "SUPERVISION", "OTHER"] as const;
export type Criterion = { criterion_id: string; code: string; title: string; weight: number; is_critical: boolean; critical_below_level: string | null; levels: { id: string; level_code: string; descriptor: string; score: number }[] };
