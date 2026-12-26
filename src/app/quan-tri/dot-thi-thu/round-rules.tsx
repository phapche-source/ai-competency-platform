"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { ActionForm } from "../action-form";
import { DUTIES } from "../dieu-hanh/shared";
import { addRoundStaffAction, removeRoundStaffAction, saveRoundRulesAction } from "./actions";

export type RoundSetup = {
  rounds: Record<string, { ai_tools: string[] | null; resources: string | null; instructions: string | null; staff: { id: string; name: string; duty: (typeof DUTIES)[number] }[] }>;
  pool: { id: string; name: string }[];
};

export function RoundRules({ id, setup }: { id: string; setup: RoundSetup }) {
  const { t } = useT();
  const r = setup.rounds[id];
  const [mode, setMode] = useState(r.ai_tools == null ? "task" : r.ai_tools.length ? "list" : "none");
  const round = <input type="hidden" name="round" value={id} />;
  return (
    <div className="grid gap-6 border-t border-slate-100 pt-4 text-sm lg:grid-cols-2">
      <ActionForm action={saveRoundRulesAction} submit={t("ew.rdSave")}>
        {round}
        <h3 className="font-semibold">{t("ew.rdRules")}</h3>
        <label className="block">{t("eo.aiMode")}<select name="ai_mode" className="input mt-1" value={mode} onChange={(e) => setMode(e.target.value)}><option value="task">{t("eo.aiTask")}</option><option value="none">{t("eo.aiNone")}</option><option value="list">{t("eo.aiList")}</option></select></label>
        {mode === "list" && <label className="block">{t("eo.aiHint")}<textarea name="ai_tools" rows={3} className="input mt-1" defaultValue={r.ai_tools?.join("\n")} /></label>}
        <label className="block">{t("eo.res")}<textarea name="resources" rows={2} className="input mt-1" defaultValue={r.resources ?? ""} /></label>
        <label className="block">{t("ew.rdInst")}<textarea name="instructions" rows={2} className="input mt-1" defaultValue={r.instructions ?? ""} /></label>
      </ActionForm>
      <div className="space-y-3">
        <h3 className="font-semibold">{t("eo.staffTitle")}</h3>
        <p className="text-slate-600">{t("ew.rdStaffLead")}</p>
        <ul className="space-y-2">
          {r.staff.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3"><span>{s.name} ({t(`eo.dutyOpt.${s.duty}`)})</span>
              <ActionForm action={removeRoundStaffAction} submit={t("ew.rdRemove")} ghost className=""><input type="hidden" name="id" value={s.id} /></ActionForm></li>
          ))}
        </ul>
        <ActionForm action={addRoundStaffAction} submit={t("ew.rdAdd")} ghost className="flex flex-wrap items-end gap-3">
          {round}
          <label>{t("eo.staffPick")}<select name="user" required defaultValue="" className="input mt-1"><option value="" disabled>{t("eo.staffPickNone")}</option>{setup.pool.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>{t("eo.duty")}<select name="duty" defaultValue="PROCTOR" className="input mt-1">{DUTIES.map((d) => <option key={d} value={d}>{t(`eo.dutyOpt.${d}`)}</option>)}</select></label>
        </ActionForm>
      </div>
    </div>
  );
}
