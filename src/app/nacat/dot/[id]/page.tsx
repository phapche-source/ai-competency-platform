import Link from "next/link";
import { notFound } from "next/navigation";
import type { MessageKey } from "@/i18n/config";
import { nacatMe, nacatText, readNacat } from "@/lib/nacat/server";
import type { RoundFile } from "@/lib/nacat/types";
import { UUID } from "@/lib/rpc-error";
import { RpcForm } from "../../form";
import { Section, Tag } from "../../ui";
import { Conflicts, Interviews, Observations, RatingTab } from "./fieldwork";
import { EvidenceTab, Overview, Samples } from "./prepare";
import { Actions, Conclusion, FeedbackTab, ImpactTab, Log } from "./result";
import type { TabProps } from "./shared";

const INSIDE = ["overview", "evidence", "samples", "interviews", "observations", "rating", "conflicts", "conclusion", "impact", "actions", "feedback", "log"] as const;
const ORG = ["overview", "evidence", "interviews", "impact", "result", "actions", "feedback"] as const;
const VIEW: Record<string, (p: TabProps) => React.ReactNode> = {
  overview: Overview, evidence: EvidenceTab, samples: Samples, interviews: Interviews, observations: Observations, rating: RatingTab, conflicts: Conflicts,
  conclusion: Conclusion, result: Conclusion, impact: ImpactTab, actions: Actions, feedback: FeedbackTab, log: Log,
};

/** One assessment round. The database cuts the data to what the reader may see; the tabs follow from that. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const [me, x] = await Promise.all([nacatMe(`/nacat/dot/${id}`), nacatText()]);
  const f = me && (await readNacat<RoundFile>("round", { p_round: id }));
  if (!f) notFound();
  const { t, day } = x;
  const T = (k: string) => t(k as MessageKey);
  const org = f.me.org_role !== null;
  const tabs: readonly string[] = f.me.inside ? INSIDE : org ? ORG.filter((k) => k !== "result" || f.round.status === "CONCLUDED") : [];
  const tab = tabs.includes(q.tab ?? "") ? q.tab! : "overview";
  const View = VIEW[tab];
  return (
    <div className="space-y-5">
      <div>
        <Link href="/nacat/lam-viec" className="text-sm text-[var(--blue)] underline">← {t("nacat.home")}</Link>
        <h1 className="mt-2 text-2xl font-bold">{f.org.name}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600"><span>{f.round.code} · {f.version.code} · {day(f.round.period_from)} – {day(f.round.period_to)}</span><Tag tone="info">{T(`nacat.stage.${f.round.status}`)}</Tag>{f.me.team_role && <Tag>{T(`nacat.teamRole.${f.me.team_role}`)}</Tag>}</p>
        {f.round.is_pilot && <p className="mt-1 text-sm text-amber-800">{t("nacat.pilotNote")}</p>}
        {f.parent && <p className="mt-1 text-sm text-slate-600">{t("nacat.reassessOf", { code: f.parent })}</p>}
        {f.child && <p className="mt-1 text-sm"><Link className="text-[var(--blue)] underline" href={`/nacat/dot/${f.child.id}`}>{t("nacat.reassessedBy", { code: f.child.code })}</Link></p>}
      </div>
      {f.me.team_role && !f.me.declared && (
        <Section title={t("nacat.declareTitle")} lead={t("nacat.declareText")}>
          <RpcForm fn="no_conflict" args={{ p_round: id }} submit={t("nacat.declare")} />
          {!f.me.inside && <p className="text-sm text-slate-500">{t("nacat.declareFirst")}</p>}
        </Section>
      )}
      {tabs.length > 0 && (
        <nav aria-label={t("nacat.myRounds")} className="flex gap-1 overflow-x-auto border-b border-slate-200 text-sm">
          {tabs.map((k) => <Link key={k} href={`/nacat/dot/${id}?tab=${k}`} aria-current={k === tab ? "page" : undefined} className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2 ${k === tab ? "border-[var(--blue)] font-semibold text-[var(--blue)]" : "border-transparent text-slate-600"}`}>{T(`nacat.tab.${k}`)}</Link>)}
        </nav>
      )}
      {tabs.length > 0 && <View f={f} x={x} q={q} />}
    </div>
  );
}
