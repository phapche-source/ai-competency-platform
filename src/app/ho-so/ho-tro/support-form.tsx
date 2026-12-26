"use client";
import { useState } from "react";
import { ActionForm } from "@/app/quan-tri/action-form";
import { useT } from "@/i18n/client";
import { sendSupportAction, withdrawSupportAction } from "./actions";

export function SupportForm() {
  const { t } = useT();
  const [extra, setExtra] = useState(false);
  return (
    <ActionForm action={sendSupportAction} submit={t("aid.send")} className="card space-y-4 text-sm">
      <fieldset className="space-y-2">
        <legend className="mb-1 font-semibold">{t("aid.want")}</legend>
        <label className="flex items-center gap-2"><input type="checkbox" name="extra" checked={extra} onChange={(e) => setExtra(e.target.checked)} />{t("aid.extra")}</label>
        {extra && <label className="ml-6 block">{t("aid.extraHint")}<input name="extra_percent" type="number" min={5} max={100} step={5} defaultValue={25} className="input mt-1 block !w-28" /></label>}
        <label className="flex items-center gap-2"><input type="checkbox" name="large_text" />{t("aid.large")}</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="read_aloud" />{t("aid.aloud")}</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="captions" />{t("aid.captions")}</label>
        <label className="block">{t("aid.venue")}<input name="venue_note" maxLength={500} className="input mt-1" /></label>
      </fieldset>
      <label className="block">{t("aid.why")}<textarea name="details" required minLength={10} maxLength={2000} rows={4} className="input mt-1" /><small className="text-slate-500">{t("aid.whyHint")}</small></label>
      <label className="block">{t("aid.doc")}<input name="document" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1 block" /><small className="text-slate-500">{t("aid.docHint")}</small></label>
      <label className="flex items-start gap-2"><input type="checkbox" name="consent" className="mt-1" required /><span>{t("aid.consent")}</span></label>
    </ActionForm>
  );
}

export function WithdrawForm({ id }: { id: string }) {
  const { t } = useT();
  return <ActionForm action={withdrawSupportAction} submit={t("aid.withdraw")} ghost><input type="hidden" name="id" value={id} /></ActionForm>;
}
