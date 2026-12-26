"use client";
import { useT } from "@/i18n/client";
import { ActionForm } from "../action-form";
import { saveRoundAction } from "./actions";

export type Round = {
  id: string; code: string; title: string; populations: string[]; opens_at: string | null; closes_at: string | null; access_code: string | null;
  max_attempts: number | null; require_profile: boolean; guardian_mode: "ASK" | "COLLECTED"; is_active: boolean; sessions: number; submitted: number;
};

/** Time in the database to the value of a datetime-local field, in Vietnam time. */
const local = (d: string | null | undefined) => (d ? new Date(new Date(d).getTime() + 7 * 3600_000).toISOString().slice(0, 16) : "");

export function RoundForm({ round }: { round?: Round }) {
  const { t } = useT();
  return (
    <ActionForm action={saveRoundAction} submit={t(round ? "xo.trSave" : "xo.trCreate")} className="space-y-4 text-sm">
      {round && <input type="hidden" name="id" value={round.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {!round && <label>{t("xo.trCode")}<input name="code" className="input mt-1" required /><small className="text-slate-500">{t("xo.trCodeHint")}</small></label>}
        <label>{t("xo.trName")}<input name="title" className="input mt-1" defaultValue={round?.title} required /></label>
        <label>{t("xo.trOpens")}<input name="opens_at" type="datetime-local" className="input mt-1" defaultValue={local(round?.opens_at)} /></label>
        <label>{t("xo.trCloses")}<input name="closes_at" type="datetime-local" className="input mt-1" defaultValue={local(round?.closes_at)} /></label>
        <label>{t("xo.trAccess")}<input name="access_code" className="input mt-1" defaultValue={round?.access_code ?? ""} autoComplete="off" /><small className="text-slate-500">{t("xo.trAccessHint")}</small></label>
        <label>{t("xo.trMax")}<input name="max_attempts" type="number" min={1} max={50} className="input mt-1" defaultValue={round?.max_attempts ?? ""} /><small className="text-slate-500">{t("xo.trMaxHint")}</small></label>
        <label>{t("xo.trGuardian")}
          <select name="guardian_mode" className="input mt-1" defaultValue={round?.guardian_mode ?? "ASK"}>
            <option value="ASK">{t("xo.trAsk")}</option><option value="COLLECTED">{t("xo.trCollected")}</option>
          </select>
        </label>
      </div>
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-1">{t("xo.trPops")}</legend>
        {["F1", "F2", "F3", "F4", "F5", "F6"].map((p) => (
          <label key={p} className="flex items-center gap-1.5"><input type="checkbox" name="populations" value={p} defaultChecked={round ? round.populations.includes(p) : true} />{p}</label>
        ))}
      </fieldset>
      <label className="flex items-center gap-2"><input type="checkbox" name="require_profile" defaultChecked={round?.require_profile ?? true} />{t("xo.trProfile")}</label>
      <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={round?.is_active ?? true} />{t("xo.trActive")}</label>
    </ActionForm>
  );
}
