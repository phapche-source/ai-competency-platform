export const DATA_VIEW = ["DPO", "PRODUCT_OWNER"];

export type Retention = {
  auto: boolean; auto_holds: number;
  policies: { id: string; code: string; category: string; description: string | null; days: number | null; basis: string | null; method: string | null; approved_at: string | null; approved_by: string | null; runnable: boolean; due: number | null; held: number | null }[];
  runs: { id: string; code: string; run_at: string; dry_run: boolean; records_affected: number; held_back: number | null; notes: string | null; by: string | null }[];
  holds: { id: string; label: string; reason: string; placed_at: string; placed_by: string | null; released_at: string | null; released_by: string | null; release_reason: string | null }[];
};
