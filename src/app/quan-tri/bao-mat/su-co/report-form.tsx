"use client";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { ActionForm } from "../../action-form";
import { reportIncidentAction } from "../actions";

export function ReportForm() {
  const { t } = useT();
  return (
    <ActionForm action={reportIncidentAction} submit={t("sx.icSend")} className="grid gap-3 sm:grid-cols-2">
      <label className="sm:col-span-2">{t("sx.icWhat")}<input name="title" required minLength={5} maxLength={200} className="input mt-1" /></label>
      <label>{t("sx.icKindLabel")}<select name="kind" className="input mt-1">{["ACCOUNT", "DATA_LEAK", "ITEM_LEAK", "ATTACK", "LOST_DEVICE", "AVAILABILITY", "OTHER"].map((k) => <option key={k} value={k}>{t(`sx.icKind.${k}` as MessageKey)}</option>)}</select></label>
      <label>{t("sx.icSevLabel")}<select name="severity" defaultValue="MEDIUM" className="input mt-1">{["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((k) => <option key={k} value={k}>{t(`sx.icSev.${k}` as MessageKey)}</option>)}</select></label>
      <label>{t("sx.icWhen")}<input name="detected" type="datetime-local" className="input mt-1" /></label>
      <label>{t("sx.icAffected")}<input name="affected" type="number" min={0} className="input mt-1" /></label>
      <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" name="personal" />{t("sx.icPersonal")}</label>
      <label className="sm:col-span-2">{t("sx.icDetail")}<textarea name="detail" rows={4} className="input mt-1" /></label>
    </ActionForm>
  );
}
