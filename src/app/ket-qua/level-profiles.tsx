import { DomainProfile, type DomainRow } from "@/components/domain-profile";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";

type Review = { id: string; kind: "LOWER_LEVEL" | "CROSS_FRAMEWORK"; from_level: string; to_level: string; framework: { name: string; level: string } | null };

/** Domain profile and board recognitions of the candidate's signed practical papers. */
export async function LevelProfiles({ names, codes }: { names: Record<string, string>; codes: Record<string, string> }) {
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data } = await supabase.rpc("app_my_level_profiles"); // no profile is better than an error above the marks
  return ((data ?? []) as { session_id: string; profile: DomainRow[]; reviews: Review[] }[]).map((x) => (
    <section key={x.session_id} className="card space-y-3 text-sm">
      <p className="text-xs text-slate-500">{codes[x.session_id]}</p>
      {x.reviews.map((r) => <p key={r.id} className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">{r.framework ? t("lp.CROSS_FRAMEWORK", { fw: `${r.framework.name} · ${r.framework.level}` }) : t("lp.LOWER_LEVEL", { from: r.from_level, to: r.to_level })}</p>)}
      <DomainProfile rows={x.profile} names={names} />
    </section>
  ));
}
