"use client";
import { ActionForm } from "@/app/quan-tri/action-form";
import { useT } from "@/i18n/client";
import { startQuizAction } from "@/lib/learn/actions";

export function StartQuiz({ purpose, frameworks = ["F1", "F2", "F3", "F4", "F5", "F6"], module, label, initial }: { purpose: "DIAGNOSTIC" | "PRACTICE"; frameworks?: string[]; module?: string; label: string; initial?: string }) {
  const { t } = useT();
  return (
    <ActionForm action={startQuizAction} submit={label} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="purpose" value={purpose} /><input type="hidden" name="module" value={module ?? ""} />
      <label className="flex items-center gap-2 text-sm">{t("ln.group")}<select name="framework" defaultValue={initial} className="input !w-auto">{frameworks.map((f) => <option key={f}>{f}</option>)}</select></label>
    </ActionForm>
  );
}
