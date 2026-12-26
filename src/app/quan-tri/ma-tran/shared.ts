export const DOMAINS = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"];
export const LEVELS = [1, 2, 3, 4, 5];
export const DIFFS = ["EASY", "MEDIUM", "HARD"];
export const BP_EDITORS = ["BLUEPRINT_OWNER", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD"];
export type FormRow = { id: string; code: string; status: string; n: number; f: string | null; bp: string | null; bp_id: string | null; at: string; manual: boolean | null; secured: string | null };
