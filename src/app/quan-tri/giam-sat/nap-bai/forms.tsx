"use client";
import { useT } from "@/i18n/client";
import { ActionForm } from "../../action-form";
import { decidePackageAction, importPackageAction } from "../actions";

export function ImportForm() {
  const { t } = useT();
  return (
    <ActionForm action={importPackageAction} submit={t("ew.offSend")} className="card space-y-3 text-sm">
      <label className="block">{t("ew.offFile")}<input type="file" name="file" required className="mt-1 block" /></label>
      <label className="block">{t("ew.offWhy")}<input name="reason" required minLength={5} className="input mt-1" /></label>
    </ActionForm>
  );
}

export function DecidePackage({ id }: { id: string }) {
  const { t } = useT();
  const note = <><input type="hidden" name="id" value={id} /><label className="block">{t("desk.reason")}<input name="note" required minLength={5} className="input mt-1" /></label></>;
  return (
    <div className="grid gap-4 border-t border-slate-100 pt-3 sm:grid-cols-2">
      <ActionForm action={decidePackageAction} submit={t("ew.offTake")}>{note}<input type="hidden" name="yes" value="1" /></ActionForm>
      <ActionForm action={decidePackageAction} submit={t("ew.reject")} ghost>{note}</ActionForm>
    </div>
  );
}
