"use client";
import { ActionForm } from "@/app/quan-tri/action-form";
import { useT } from "@/i18n/client";
import { replyCaseAction } from "./actions";

export function ReplyForm({ id }: { id: string }) {
  const { t } = useT();
  return (
    <ActionForm action={replyCaseAction} submit={t("cs.send")}>
      <input type="hidden" name="id" value={id} />
      <label className="block font-medium">{t("cs.reply")}<textarea name="body" required minLength={10} maxLength={4000} rows={5} placeholder={t("cs.replyPh")} className="input mt-1 font-normal" /></label>
    </ActionForm>
  );
}
