"use client";
import { useT } from "@/i18n/client";
import type { Support } from "@/app/ho-so/ho-tro/shared";
import { ActionForm } from "../action-form";
import { decideSupportAction } from "./actions";

export function DecideSupport({ id, ask }: { id: string; ask: Support }) {
  const { t } = useT();
  return (
    <div className="grid gap-5 border-t border-slate-100 pt-3 md:grid-cols-2">
      <ActionForm action={decideSupportAction} submit={t("ew.approve")}>
        <input type="hidden" name="id" value={id} /><input type="hidden" name="yes" value="1" />
        <p className="font-medium">{t("ew.supGive")}</p>
        <label className="block">{t("aid.extraHint")}<input name="extra_percent" type="number" min={0} max={100} defaultValue={ask.extra_percent ?? ""} className="input mt-1 block !w-28" /></label>
        {([["large_text", "aid.large"], ["read_aloud", "aid.aloud"], ["captions", "aid.captions"]] as const).map(([k, label]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" name={k} defaultChecked={!!ask[k]} />{t(label)}</label>)}
        <label className="block">{t("aid.venue")}<input name="venue_note" maxLength={500} defaultValue={ask.venue_note ?? ""} className="input mt-1" /></label>
        <label className="block">{t("ew.supUntil")}<input name="until" type="date" className="input mt-1 block !w-44" /></label>
        <label className="block">{t("ew.supNote")}<input name="note" className="input mt-1" /></label>
      </ActionForm>
      <ActionForm action={decideSupportAction} submit={t("ew.reject")} ghost>
        <input type="hidden" name="id" value={id} />
        <label className="block">{t("ew.supWhyNot")}<textarea name="note" required minLength={5} rows={3} className="input mt-1" /></label>
      </ActionForm>
    </div>
  );
}
