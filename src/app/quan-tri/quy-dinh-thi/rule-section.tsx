"use client";
import { useT } from "@/i18n/client";
import { dateLocale } from "@/i18n/config";
import { ActionForm } from "../action-form";
import { activateRuleAction, saveRuleAction } from "./actions";
import { RULE_FIELDS, type Rule, type RuleField, type RuleKind } from "./shared";

export function RuleSection({ kind, rules, canApprove }: { kind: RuleKind; rules: Rule[]; canApprove: boolean }) {
  const { t, locale } = useT();
  const at = (d: string | null) => (d ? new Date(d).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "");
  const fields = Object.entries(RULE_FIELDS[kind]) as [RuleField, "num" | "bool"][];
  const now = rules.find((r) => r.status === "ACTIVE");
  const base = now ?? rules[0];
  return (
    <section className="card space-y-4 text-sm">
      <h2 className="text-base font-semibold">{t(`eo.ruKind.${kind}`)}</h2>
      {!now && <p className="text-slate-600">{t("eo.ruNone")}</p>}
      <ul className="divide-y divide-slate-100">
        {rules.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start gap-3 py-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-2"><b>{t("eo.ruVer", { v: r.version })}</b><span className={`badge ${r.status === "ACTIVE" ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(`eo.ruSt.${r.status}`)}</span></p>
              <ul>{fields.filter(([k]) => r.value[k] != null).map(([k]) => <li key={k}>{t(`eo.ruF.${k}`)}: <b>{typeof r.value[k] === "boolean" ? (r.value[k] ? "✓" : "✗") : String(r.value[k])}</b></li>)}</ul>
              {r.note && <p className="text-slate-600">{r.note}</p>}
              <p className="text-xs text-slate-500">{r.created_by && t("eo.ruBy", { name: r.created_by, at: at(r.created_at) })} {r.approved_at && t("eo.ruOk", { name: r.approved_by ?? "", at: at(r.approved_at) })}</p>
            </div>
            {canApprove && (
              <ActionForm action={activateRuleAction} submit={t(r.status === "ACTIVE" ? "eo.ruOff" : "eo.ruOn")} ghost>
                <input type="hidden" name="id" value={r.id} /><input type="hidden" name="on" value={r.status === "ACTIVE" ? "0" : "1"} />
              </ActionForm>
            )}
          </li>
        ))}
      </ul>
      <details>
        <summary className="cursor-pointer text-[var(--brand)]">{t("eo.ruNew")}</summary>
        <ActionForm key={rules.length} action={saveRuleAction} submit={t("desk.save")} className="mt-3 space-y-3">
          <input type="hidden" name="kind" value={kind} />
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map(([k, type]) => type === "bool"
              ? <label key={k} className="flex items-center gap-2 self-end pb-2"><input type="checkbox" name={k} defaultChecked={!!base?.value[k]} />{t(`eo.ruF.${k}`)}</label>
              : <label key={k}>{t(`eo.ruF.${k}`)}<input name={k} type="number" min={0} step="any" defaultValue={base?.value[k] == null ? "" : String(base.value[k])} className="input mt-1" /></label>)}
          </div>
          <label className="block">{t("eo.ruNote")}<textarea name="note" rows={2} maxLength={500} className="input mt-1" /></label>
        </ActionForm>
      </details>
    </section>
  );
}
