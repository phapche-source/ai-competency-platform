"use client";
import { useT } from "@/i18n/client";
import { ActionForm } from "../../action-form";
import { caseStepAction, proposeAction, signCaseAction } from "../actions";

export function StepForm({ id, step, submit, label, rows = 2, ghost }: { id: string; step: "ESCALATED" | "CLOSED" | "NOTE" | "NOTIFIED"; submit: string; label: string; rows?: number; ghost?: boolean }) {
  return (
    <ActionForm action={caseStepAction} submit={submit} ghost={ghost}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="step" value={step} />
      <label className="block">{label}<textarea name="note" required minLength={10} maxLength={2000} rows={rows} className="input mt-1" /></label>
    </ActionForm>
  );
}

export function ProposeForm({ id, rule }: { id: string; rule: string | null }) {
  const { t } = useT();
  return (
    <ActionForm action={proposeAction} submit={t("ew.proposeSend")}>
      <input type="hidden" name="id" value={id} />
      <fieldset className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2"><input type="radio" name="status" value="dismissed" required />{t("ew.dismissed")}</label>
        <label className="flex items-center gap-2"><input type="radio" name="status" value="upheld" />{t("ew.upheld")}</label>
      </fieldset>
      <label className="block">{t("ew.proposeWhy")}<textarea name="decision" required minLength={20} maxLength={4000} rows={5} className="input mt-1" /></label>
      <label className="block">{t("ew.proposeRule")}<input name="rule" required maxLength={120} defaultValue={rule ?? ""} className="input mt-1" /></label>
    </ActionForm>
  );
}

export function SignForms({ id }: { id: string }) {
  const { t } = useT();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <ActionForm action={signCaseAction} submit={t("ew.sign")} confirm={t("ew.signAsk")}><input type="hidden" name="id" value={id} /><input type="hidden" name="agree" value="1" /><p>{t("ew.signLead")}</p></ActionForm>
      <ActionForm action={signCaseAction} submit={t("ew.giveBack")} ghost><input type="hidden" name="id" value={id} /><label className="block">{t("desk.reason")}<textarea name="note" required minLength={10} rows={2} className="input mt-1" /></label></ActionForm>
    </div>
  );
}
