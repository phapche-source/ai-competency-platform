import "server-only";
import { createUserClient } from "@/lib/supabase/server";

export type CoverageRow = { population: string; blueprint: string | null; target: number; total: number; ready: number; byDifficulty: Record<string, { have: number; need: number }> };

export type ItemCount = { population: string | null; status: string; kind: string | null; difficulty: string | null; n: number };

/** Items by group, status, kind and difficulty, counted in the database for every staff role. */
export async function itemCounts(): Promise<ItemCount[]> {
  const db = await createUserClient();
  const { data, error } = await db.rpc("app_item_counts");
  if (error) throw new Error(error.message);
  return (data as ItemCount[] | null) ?? [];
}

/** Theory item counts per framework vs the active V-THRIVE theory blueprint (Blueprint 31/10/2026, Table 5). */
export async function theoryCoverage(): Promise<CoverageRow[]> {
  const db = await createUserClient();
  const [{ data: bps }, { data: cells }, items] = await Promise.all([
    db.from("blueprints").select("id,blueprint_code,population_framework_code,total_items,status").like("blueprint_code", "VT-THEORY-%").neq("status", "RETIRED"),
    db.from("blueprint_cells").select("blueprint_id,difficulty_class,item_count"),
    itemCounts(),
  ]);

  return ["F1", "F2", "F3", "F4", "F5", "F6"].map((f) => {
    const bp = (bps ?? []).find((b) => b.population_framework_code === f) ?? null;
    const need: Record<string, number> = { EASY: 0, MEDIUM: 0, HARD: 0 };
    for (const c of cells ?? []) if (bp && c.blueprint_id === bp.id && c.difficulty_class) need[c.difficulty_class] += c.item_count ?? 0;
    const mine = items.filter((i) => i.population === f && i.kind === "THEORY_MCQ" && i.status !== "RETIRED");
    const sum = (list: ItemCount[]) => list.reduce((n, i) => n + i.n, 0);
    const byDifficulty = Object.fromEntries(
      Object.keys(need).map((d) => [d, { have: sum(mine.filter((i) => i.difficulty === d)), need: need[d] }]),
    );
    return {
      population: f,
      blueprint: bp?.blueprint_code ?? null,
      target: bp?.total_items ?? 130,
      total: sum(mine),
      ready: sum(mine.filter((i) => i.status === "ACTIVE")),
      byDifficulty,
    };
  });
}
