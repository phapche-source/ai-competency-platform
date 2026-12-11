import "server-only";
import { createUserClient } from "@/lib/supabase/server";

export type CoverageRow = { population: string; blueprint: string | null; target: number; total: number; ready: number; byDifficulty: Record<string, { have: number; need: number }> };

/** Theory item counts per framework vs the active V-THRIVE theory blueprint (Blueprint 31/10/2026, Table 5). */
export async function theoryCoverage(): Promise<CoverageRow[]> {
  const db = await createUserClient();
  const [{ data: bps }, { data: cells }, { data: items }] = await Promise.all([
    db.from("blueprints").select("id,blueprint_code,population_framework_code,total_items,status").like("blueprint_code", "VT-THEORY-%").neq("status", "RETIRED"),
    db.from("blueprint_cells").select("blueprint_id,difficulty_class,item_count"),
    db.from("items").select("population_framework_code,difficulty_class,status,item_kind").in("item_kind", ["THEORY_MCQ"]),
  ]);

  return ["F1", "F2", "F3", "F4", "F5", "F6"].map((f) => {
    const bp = (bps ?? []).find((b) => b.population_framework_code === f) ?? null;
    const need: Record<string, number> = { EASY: 0, MEDIUM: 0, HARD: 0 };
    for (const c of cells ?? []) if (bp && c.blueprint_id === bp.id && c.difficulty_class) need[c.difficulty_class] += c.item_count ?? 0;
    const mine = (items ?? []).filter((i) => i.population_framework_code === f);
    const byDifficulty = Object.fromEntries(
      Object.keys(need).map((d) => [d, { have: mine.filter((i) => i.difficulty_class === d).length, need: need[d] }]),
    );
    return {
      population: f,
      blueprint: bp?.blueprint_code ?? null,
      target: bp?.total_items ?? 130,
      total: mine.length,
      ready: mine.filter((i) => i.status === "ACTIVE").length,
      byDifficulty,
    };
  });
}
