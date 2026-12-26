import { ActionForm } from "@/app/quan-tri/action-form";
import { Field, Pick } from "@/components/fields";
import { Stats } from "@/components/report/charts";
import { PeriodForm, ReportPage, Section, Table } from "@/components/report/parts";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { addCostAction, removeCostAction } from "@/lib/report/actions";
import { period, type PeriodQuery } from "@/lib/report/period";
import { COST_KINDS, type Balance } from "@/lib/report/types";
import { rpc } from "@/lib/rpc";

const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")} đ`;

export default async function Page({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const p = period(await searchParams);
  const [{ t }, { data: d, error }] = await Promise.all([getT(), rpc<Balance>("app_rpt_balance", { p_from: p.from, p_to: p.to, p_test: p.trial })]);
  const name = (k: string) => (k === "?" ? t("rpt.unknown") : k === "YES" ? t("rpt.yes") : k === "NO" ? t("rpt.no") : k);
  return (
    <ReportPage href="/quan-tri/bao-cao/can-bang" lead={t("rpt.balanceLead")}>
      <PeriodForm p={p} />
      {error && <p className="card text-sm text-red-700">{error}</p>}
      {d && <>
        {["REGION", "LANGUAGE", "SUPPORT", "GENDER"].map((dim) => (
          <Section key={dim} title={t(`rpt.d${dim}` as MessageKey)}>
            <Table empty={t("rpt.none")} head={[t("rpt.group"), t("rpt.registered"), t("rpt.attended"), t("rpt.sat"), t("rpt.average"), t("rpt.certRate")]}
              rows={d.groups.filter((g) => g.dim === dim).map((g) => [name(g.key), g.registered, g.attended, g.sat, g.score === null ? null : `${g.score}%`, g.certified_rate === null ? null : `${g.certified_rate}%`])} />
          </Section>
        ))}
        <p className="text-xs text-slate-500">{t("rpt.hidden")}</p>
        <h2 className="pt-2 text-lg font-semibold">{t("rpt.cost")}</h2>
        <p className="text-sm text-slate-600">{t("rpt.costLead")}</p>
        <Stats items={[{ label: t("rpt.costTotal"), value: vnd(d.cost_total) }, { label: t("rpt.costPerSat"), value: d.sat ? vnd(d.cost_total / d.sat) : "—", note: `${t("rpt.sat")}: ${d.sat}` }, { label: t("rpt.costPerCert"), value: d.verified_people ? vnd(d.cost_total / d.verified_people) : "—", note: `${t("rpt.certified")}: ${d.verified_people}` }]} />
        <Section title={t("rpt.costTotal")}>
          <Table empty={t("rpt.none")} head={[t("rpt.costMonth"), t("rpt.costKind"), t("rpt.costAmount"), t("rpt.costNote"), ...(d.can_cost ? [" "] : [])]}
            rows={d.costs.map((c) => [c.month.split("-").reverse().join("/"), t(`rpt.c${c.category}` as MessageKey), vnd(c.amount), c.note, ...(d.can_cost ? [<ActionForm key="x" action={removeCostAction} submit={t("rpt.costRemove")} confirm={t("rpt.costAsk")} ghost><input type="hidden" name="id" value={c.id} /></ActionForm>] : [])])} />
          {d.can_cost && <ActionForm action={addCostAction} submit={t("rpt.costAdd")} className="grid items-end gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field name="month" type="month" required label={t("rpt.costMonth")} defaultValue={p.to.slice(0, 7)} />
            <Pick name="category" label={t("rpt.costKind")} options={COST_KINDS.map((c) => ({ value: c, label: t(`rpt.c${c}` as MessageKey) }))} />
            <Field name="amount" required inputMode="numeric" label={t("rpt.costAmount")} />
            <Field name="note" label={t("rpt.costNote")} />
          </ActionForm>}
        </Section>
      </>}
    </ReportPage>
  );
}
