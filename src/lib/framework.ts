import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicClient } from "@/lib/supabase/public";
import { getSessionUser } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { ttlCache } from "@/lib/ttl-cache";

export type Bilingual = { vi: string; en: string };
export type Population = { code: string; name: Bilingual; description: string | null; minLevel: string | null; maxLevel: string | null; trackId: string | null };
export type Domain = { code: string; name: Bilingual; focus: Bilingual; order: number };
export type Competency = { code: string; domain: string; name: Bilingual; descriptor: Bilingual; order: number };
export type Level = { code: string; order: number; name: Bilingual; descriptor: Bilingual };
export type EligibilityBand = { code: string; min: number; max: number; maxPracticalLevel: string | null; scaleMax: number; status: string };
export type PracticalSpec = { level: string; titleVi: string; titleEn: string; duration: string; marks: string; passPct: number | null; evidence: string; capability: string; status: string; note: string | null };

/** Population (đối tượng) codes are fixed by V-THRIVE 1.2. */
export const POPULATION_CODES = ["F1", "F2", "F3", "F4", "F5", "F6"] as const;

/** Reference data that rarely changes: read once a minute per set of roles, because roles decide which rows are visible. */
export async function loadFramework() {
  const user = await getSessionUser().catch(() => null);
  const who = user ? `user:${[...user.roles].sort().join(",")}` : "visitor";
  return ttlCache(`framework:${who}`, 60_000, async () => readFramework(user ? await createUserClient() : publicClient(), Boolean(user)));
}

async function readFramework(db: SupabaseClient, signedIn: boolean) {
  const [pop, tracks, ref, comp, lv, bands, pls] = await Promise.all([
    db.from("population_profiles").select("population_code,name,name_vi,description,minimum_level,maximum_level"),
    signedIn
      ? db.from("tracks").select("id,code,name,name_en")
      : db.from("tracks").select("code,name,name_en").then((r) => ({ ...r, data: (r.data ?? []).map((t) => ({ ...t, id: null as string | null })) })),
    db.from("vthrive_reference").select("domain_code,name,focus,display_order"),
    db.from("vthrive_competencies").select("competency_code,domain_code,name,name_vi,implementation_descriptor_en,implementation_descriptor_vi,display_order"),
    db.from("vthrive_levels").select("level_code,level_order,name,name_vi,descriptor,descriptor_vi"),
    db.from("theory_eligibility_bands").select("band_code,min_score,max_score,max_practical_level,score_scale_max,status"),
    db.from("practical_level_specs").select("level_code,certification_title_vi,certification_title_en,duration_text,marks_breakdown,pass_threshold_pct,required_evidence,expected_capability,status,note"),
  ]);
  // Core ontology must load; tracks/bands/practical specs may be hidden by RLS for visitors.
  for (const r of [pop, ref, comp, lv]) if (r.error) throw new Error(r.error.message);

  const trackByCode = new Map((tracks.data ?? []).map((t) => [t.code, t]));
  const populations: Population[] = (pop.data ?? [])
    .map((p) => ({
      code: p.population_code,
      name: { vi: p.name_vi ?? p.name, en: p.name },
      description: p.description,
      minLevel: p.minimum_level,
      maxLevel: p.maximum_level,
      trackId: trackByCode.get(p.population_code)?.id ?? null,
    }))
    .sort((a, b) => a.code.localeCompare(b.code));

  const domains: Domain[] = (ref.data ?? [])
    .map((d) => ({ code: d.domain_code, name: d.name, focus: d.focus, order: d.display_order }))
    .sort((a, b) => a.order - b.order);

  const competencies: Competency[] = (comp.data ?? [])
    .map((c) => ({
      code: c.competency_code,
      domain: c.domain_code,
      name: { vi: c.name_vi ?? c.name, en: c.name },
      descriptor: { vi: c.implementation_descriptor_vi ?? "", en: c.implementation_descriptor_en ?? "" },
      order: c.display_order,
    }))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

  const levels: Level[] = (lv.data ?? [])
    .map((l) => ({ code: l.level_code, order: l.level_order, name: { vi: l.name_vi ?? l.name, en: l.name }, descriptor: { vi: l.descriptor_vi ?? "", en: l.descriptor ?? "" } }))
    .sort((a, b) => a.order - b.order);

  const eligibility: EligibilityBand[] = (bands.data ?? [])
    .map((b) => ({ code: b.band_code, min: Number(b.min_score), max: Number(b.max_score), maxPracticalLevel: b.max_practical_level, scaleMax: Number(b.score_scale_max), status: b.status }))
    .sort((a, b) => a.min - b.min);

  const practical: PracticalSpec[] = (pls.data ?? [])
    .map((s) => ({ level: s.level_code, titleVi: s.certification_title_vi, titleEn: s.certification_title_en, duration: s.duration_text, marks: s.marks_breakdown, passPct: s.pass_threshold_pct, evidence: s.required_evidence, capability: s.expected_capability, status: s.status, note: s.note }))
    .sort((a, b) => a.level.localeCompare(b.level));

  return { populations, domains, competencies, levels, eligibility, practical };
}
