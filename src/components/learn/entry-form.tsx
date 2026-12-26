"use client";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Area, Field, Pick } from "@/components/fields";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { saveEntryAction } from "@/lib/learn/actions";
import type { Entry } from "@/lib/learn/types";

export function EntryForm({ e }: { e?: Entry }) {
  const { t } = useT();
  return (
    <ActionForm action={saveEntryAction} submit={t("ln.pfSave")} className="mt-3 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={e?.id ?? ""} />
      <Field name="title" required label={t("ln.pfTitle")} defaultValue={e?.title} />
      <Pick name="entry_type" label={t("ln.pfType")} defaultValue={e?.entry_type} options={["ARTIFACT", "PROJECT", "REFLECTION", "CERTIFICATE", "FEEDBACK"].map((x) => ({ value: x, label: t(`ln.p${x}` as MessageKey) }))} />
      <Area className="sm:col-span-2" name="description" maxLength={4000} label={t("ln.pfDesc")} defaultValue={e?.description ?? ""} />
      <Field className="sm:col-span-2" name="evidence_ref" type="url" maxLength={1000} label={t("ln.pfLink")} defaultValue={e?.evidence_ref ?? ""} />
      <Area className="sm:col-span-2" name="ai_declaration" maxLength={1000} rows={2} label={t("ln.pfAi")} defaultValue={e?.ai_declaration ?? ""} />
    </ActionForm>
  );
}
