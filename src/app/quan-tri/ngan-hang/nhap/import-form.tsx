"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { importAction, type ImportState } from "./actions";

export function ImportForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState<ImportState | undefined, FormData>(importAction, undefined);
  const canCommit = state?.mode === "preview" && !state.error && (state.errors?.length ?? 0) === 0 && (state.summary?.total ?? 0) > 0;

  return (
    <form action={action} className="space-y-6">
      <div className="card grid gap-4 md:grid-cols-3">
        <label className="text-sm">{t("adm.impPopulation")}
          <select name="population" className="input mt-1" defaultValue="F6">
            {["F1", "F2", "F3", "F4", "F5", "F6"].map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        <label className="text-sm">{t("adm.impStage")}
          <select name="stage" className="input mt-1" defaultValue="THEORY">
            <option value="THEORY">{t("adm.impTheory")}</option>
            {["L1", "L2", "L3", "L4", "L5"].map((l) => <option key={l} value={l}>{t("adm.impPractical", { l })}</option>)}
          </select>
        </label>
        <label className="text-sm">{t("adm.impFile")}
          <input name="file" type="file" accept=".xlsx" required className="input mt-1" />
        </label>
        <div className="flex gap-3 md:col-span-3">
          <button className="btn-ghost" name="intent" value="preview" disabled={pending}>{t("adm.impCheck")}</button>
          <button className="btn" name="intent" value="commit" disabled={pending || !canCommit}>{t("adm.impCommit")}</button>
          {pending && <span className="text-sm text-slate-500">{t("adm.impWorking")}</span>}
        </div>
        <p className="text-xs text-slate-500 md:col-span-3">{t("adm.impNote")}</p>
      </div>

      {state?.error && <p className="card border-red-200 text-sm text-red-700">{state.error}</p>}

      {state?.result && (
        <div className="card border-green-200 text-sm">
          <p className="font-semibold text-green-700">{t("adm.impInserted", { n: state.result.inserted })}</p>
          {state.result.skippedExisting.length > 0 && <p>{t("adm.impSkipped", { n: state.result.skippedExisting.length })}</p>}
          {state.result.failed.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-red-700">{state.result.failed.map((f) => <li key={f.itemCode}>{f.itemCode}: {f.message}</li>)}</ul>
          )}
        </div>
      )}

      {state?.summary && (
        <div className="card space-y-3 text-sm">
          <p className="font-semibold">{t("adm.impRead", { n: state.summary.total })}</p>
          <Counts title={t("adm.difficulty")} data={state.summary.byDifficulty} />
          <Counts title={t("adm.level")} data={state.summary.byLevel} />
          <Counts title={t("adm.domain")} data={state.summary.byDomain} />
          {state.skippedSheets && state.skippedSheets.length > 0 && (
            <p className="text-slate-500">{t("adm.impSkippedSheets", { list: state.skippedSheets.join(", ") })}</p>
          )}
          {state.errors && state.errors.length > 0 && (
            <div>
              <p className="font-semibold text-red-700">{t("adm.impErrors", { n: state.errors.length })}</p>
              <ul className="list-disc pl-5 text-red-700">{state.errors.slice(0, 50).map((e, i) => <li key={i}>{t("adm.impRow", { sheet: e.sheet, row: e.row, msg: e.message })}</li>)}</ul>
            </div>
          )}
          {state.sample && (
            <table className="tbl">
              <thead><tr><th>{t("adm.code")}</th><th>{t("adm.competency")}</th><th>{t("adm.level")}</th><th>{t("adm.difficulty")}</th><th>{t("adm.question")}</th></tr></thead>
              <tbody>{state.sample.map((s) => <tr key={s.itemCode}><td className="font-mono text-xs">{s.itemCode}</td><td>{s.competency}</td><td>L{s.level}</td><td>{s.difficulty}</td><td className="max-w-md truncate">{s.stem}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      )}
    </form>
  );
}

function Counts({ title, data }: { title: string; data: Record<string, number> }) {
  return (
    <p><span className="text-slate-500">{title}: </span>
      {Object.entries(data).sort().map(([k, v]) => <span key={k} className="badge mr-1">{k}: {v}</span>)}
    </p>
  );
}
