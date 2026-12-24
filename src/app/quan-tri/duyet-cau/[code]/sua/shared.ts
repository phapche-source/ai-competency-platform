export type Bilingual = { vi: string; en: string };
export type EditableItem = {
  code: string; revision: number; stem: Bilingual; options: { key: string; text: Bilingual; why: string }[]; correct: string;
  rationale: Bilingual; difficulty: string; cognitive: string; license: string; policy: string;
};
/** Questions in use are never edited in place: saving makes a new draft version. */
export const LIVE_STATES = ["ACTIVE", "APPROVAL_RELEASE", "PILOT"];
export const COGNITIVE = ["REMEMBER", "UNDERSTAND", "APPLY", "ANALYZE", "EVALUATE", "CREATE"];
