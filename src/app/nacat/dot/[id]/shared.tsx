import type { MessageKey } from "@/i18n/config";
import type { Txt } from "@/lib/nacat/server";
import type { DomainScore, Evidence, RoundFile } from "@/lib/nacat/types";
import { Table, Tag, toneOf } from "../../ui";

export type TabProps = { f: RoundFile; x: Txt; q: Record<string, string | undefined> };

/** What the reader may do here, from their part in the round. The database applies the same rules again. */
export function rights(f: RoundFile) {
  const { me, round } = f;
  const on = (...s: string[]) => s.includes(round.status);
  const role = me.declared ? me.team_role : null;
  const rater = role === "LEAD" || role === "ASSESSOR";
  const writer = me.org_role === "OWNER" || me.org_role === "CONTRIBUTOR";
  return { on, role, rater, writer, field: rater && on("ASSESSING"), prep: rater && on("EVIDENCE", "ASSESSING") };
}

export const tr = (x: Txt) => (k: string) => x.t(k as MessageKey);

export const indicatorOptions = (f: RoundFile, x: Txt): [string, string][] => f.indicators.map((i) => [i.id, `${i.code} · ${x.two(i.title_vi, i.title_en)}`]);
export const evidenceOptions = (f: RoundFile, list: Evidence[] = f.evidence.filter((e) => e.status !== "SUPERSEDED")): [string, string][] => list.map((e) => [e.id, `${e.code} · ${e.title}`]);
export const codesOf = (f: RoundFile, ids: string[]) => f.indicators.filter((i) => ids.includes(i.id)).map((i) => i.code).join(", ");

/** "E3 Kỹ thuật hoặc E4 Vận hành; nhật ký" for the evidence a domain still lacks. */
export function missingText(d: DomainScore, x: Txt) {
  const T = tr(x);
  return d.missing.map((m) => (m === "LOG" ? T("nacat.log") : m.map((g) => `${g} ${T(`nacat.groups.${g}`)}`).join(` ${T("nacat.or")} `))).join("; ");
}

export function Scorecard({ f, x }: { f: RoundFile; x: Txt }) {
  const T = tr(x);
  const name = (code: string) => x.name(f.domains.find((d) => d.code === code)?.name ?? null);
  return (
    <>
      <Table head={[T("nacat.domain"), T("nacat.metN"), T("nacat.partialN"), T("nacat.notMetN"), T("nacat.naN"), T("nacat.refScore"), T("nacat.coverage"), T("nacat.status")]}>
        {f.compute?.domains.map((d) => (
          <tr key={d.code}><td>{d.code} · {name(d.code)}{d.missing.length > 0 && <span className="block text-xs text-amber-800">{x.t("nacat.missing", { list: missingText(d, x) })}</span>}</td><td>{d.met}/{d.total}</td><td>{d.partial}</td><td>{d.not_met}</td><td>{d.na}</td><td>{x.num(d.score)}</td><td>{d.coverage == null ? "—" : `${x.num(d.coverage)}%`}</td><td><Tag tone={toneOf(d.status)}>{T(`nacat.domStatus.${d.status}`)}</Tag></td></tr>
        ))}
      </Table>
      <p className="text-xs text-slate-500">{T("nacat.refNote")}</p>
    </>
  );
}

export function Gates({ f, x }: { f: RoundFile; x: Txt }) {
  const T = tr(x);
  const why = (g: string) => { const k = `nacat.gateReason.${g}`; const s = T(k); return s === k ? g : s; };
  return (
    <ul className="space-y-2 text-sm">
      {(["G1", "G2", "G3", "G4", "G5"] as const).map((g) => {
        const open = f.compute?.gates[g] ?? [];
        return <li key={g} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 p-3"><span><b>{g}.</b> {T(`nacat.gate.${g}`)}{open.length > 0 && <span className="block text-amber-800">{x.t("nacat.missing", { list: open.map(why).join(", ") })}</span>}</span><Tag tone={open.length ? "warn" : "good"}>{T(open.length ? "nacat.notMet" : "nacat.gateOk")}</Tag></li>;
      })}
    </ul>
  );
}
