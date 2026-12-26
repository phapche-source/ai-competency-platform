import Link from "next/link";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Badge, PageHead, Table } from "../../ui";
import { incidentStepAction } from "../actions";
import { SECURITY_VIEW } from "../shared";
import { ReportForm } from "./report-form";

type Incident = {
  id: string; code: string; kind: string; severity: string; title: string; detail: string | null; personal_data: boolean; affected: number | null; detected_at: string; reporter: string | null; source: string; status: string;
  contained_at: string | null; closed_at: string | null; leaders_told_at: string | null; authority_told_at: string | null; people_told_at: string | null; root_cause: string | null; prevention: string | null; leaders_due: string; authority_due: string | null; late: boolean;
};
type Data = { rows: Incident[]; notes: { at: string; by: string | null; text: string }[] | null; failed_24h: number };
const SEV = { LOW: "grey", MEDIUM: "amber", HIGH: "red", CRITICAL: "red" } as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await requireRole(SECURITY_VIEW);
  const [{ id }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const one = id && UUID.test(id) ? id : null;
  const { data, error } = await supabase.rpc("app_incidents", { p_id: one });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as Data;
  const sev = (s: string) => <Badge tone={SEV[s as keyof typeof SEV]}>{t(`sx.icSev.${s}` as MessageKey)}</Badge>;
  if (one && d.rows[0]) {
    const i = d.rows[0];
    const steps: [string, string | null, string | null][] = [
      ["CONTAINED", i.contained_at, null], ["LEADERS", i.leaders_told_at, i.leaders_due], ...(i.personal_data ? [["AUTHORITY", i.authority_told_at, i.authority_due], ["PEOPLE", i.people_told_at, null]] as [string, string | null, string | null][] : []),
    ];
    return (
      <div className="space-y-5">
        <Link className="text-sm text-[var(--brand)] underline" href="/quan-tri/bao-mat/su-co">{t("common.back")}</Link>
        <PageHead title={`${i.code}: ${i.title}`} lead={<>{sev(i.severity)} {t(`sx.icKind.${i.kind}` as MessageKey)} · {t("sx.icFound", { date: whenVn(i.detected_at, locale) })} · {i.reporter ?? t("sx.system")}</>} />
        <section className="card space-y-2 text-sm">
          {i.detail && <p className="whitespace-pre-wrap">{i.detail}</p>}
          {i.personal_data && <p className="font-semibold text-red-700">{t("sx.icPersonal")}{i.affected != null && ` (${i.affected})`}</p>}
          <ul className="space-y-1">{steps.map(([s, at, due]) => <li key={s} className="flex flex-wrap gap-2"><span className="w-64">{t(`sx.icStep.${s}` as MessageKey)}</span>{at ? <Badge tone="green">{whenVn(at, locale)}</Badge> : <Badge tone={due && new Date(due) < new Date() ? "red" : "amber"}>{due ? t("sx.icBefore", { date: whenVn(due, locale) }) : t("sx.icNotYet")}</Badge>}</li>)}</ul>
          {i.root_cause && <p><b>{t("sx.icStep.CAUSE")}:</b> {i.root_cause}</p>}
          {i.prevention && <p><b>{t("sx.icStep.PREVENTION")}:</b> {i.prevention}</p>}
        </section>
        {i.status !== "CLOSED" && (
          <section className="card text-sm">
            <ActionForm action={incidentStepAction} submit={t("sx.icAdd")}>
              <input type="hidden" name="id" value={i.id} />
              <label className="block">{t("sx.action")}<select name="step" className="input mt-1">{["NOTE", "CONTAINED", "LEADERS", ...(i.personal_data ? ["AUTHORITY", "PEOPLE"] : []), "CAUSE", "PREVENTION", "CLOSED"].map((s) => <option key={s} value={s}>{t(`sx.icStep.${s}` as MessageKey)}</option>)}</select></label>
              <label className="block">{t("sx.icText")}<textarea name="text" required minLength={5} rows={3} className="input mt-1" /></label>
            </ActionForm>
          </section>
        )}
        <section className="card space-y-2 text-sm"><h2 className="font-semibold">{t("sx.icLog")}</h2>{!d.notes?.length && <p className="text-slate-500">{t("sx.none")}</p>}{d.notes?.map((n, k) => {
          const m = n.text.match(/^\[([A-Z]+)\] /);
          return <p key={k} className="border-t border-slate-100 pt-2"><span className="text-xs text-slate-500">{whenVn(n.at, locale)} · {n.by}</span><br />{m && <b>{t(`sx.icStep.${m[1]}` as MessageKey)}: </b>}{m ? n.text.slice(m[0].length) : n.text}</p>;
        })}</section>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <PageHead title={t("sx.icTitle")} lead={t("sx.icLead", { n: d.failed_24h })} />
      <details className="card text-sm"><summary className="cursor-pointer font-semibold">{t("sx.icReport")}</summary><div className="mt-3"><ReportForm /></div></details>
      <details className="card text-sm"><summary className="cursor-pointer font-semibold">{t("sx.icGuide")}</summary><ol className="mt-3 list-decimal space-y-1 pl-5">{["g1", "g2", "g3", "g4", "g5"].map((g) => <li key={g}>{t(`sx.icG.${g}` as MessageKey)}</li>)}</ol></details>
      <Table empty={!d.rows.length && t("sx.icNone")} head={[t("sx.icCode"), t("sx.icWhat"), t("sx.icSevLabel"), t("sx.date"), t("sx.status")]}>
        {d.rows.map((i) => (
          <tr key={i.id}><td><Link className="font-mono text-[var(--brand)] underline" href={`?id=${i.id}`}>{i.code}</Link></td><td>{i.title}<div className="text-xs text-slate-500">{t(`sx.icKind.${i.kind}` as MessageKey)}{i.source === "SYSTEM" && ` · ${t("sx.icAuto")}`}</div></td><td>{sev(i.severity)}</td><td className="whitespace-nowrap text-xs">{whenVn(i.detected_at, locale)}</td>
            <td><Badge tone={i.status === "CLOSED" ? "green" : "amber"}>{t(`sx.icSt.${i.status}` as MessageKey)}</Badge>{i.late && i.status !== "CLOSED" && <Badge tone="red">{t("sx.late")}</Badge>}</td></tr>
        ))}
      </Table>
    </div>
  );
}
