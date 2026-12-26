"use client";
import { useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { ActionForm } from "../../action-form";
import { previewCopyAction, saveCopyAction } from "../actions";

export type CopyText = { subject: string; lead: string; notes: string[]; button: string };

export function CopyEditor({ kind, locale, text, active }: { kind: string; locale: "vi" | "en"; text: CopyText; active: boolean }) {
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{ subject: string; html: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div ref={box} className="space-y-4">
      <ActionForm action={saveCopyAction} submit={t("sx.save")}>
        <input type="hidden" name="kind" value={kind} /><input type="hidden" name="locale" value={locale} />
        <label className="block">{t("sy.emSubject")}<input name="subject" defaultValue={text.subject} maxLength={200} required className="input mt-1" /></label>
        <label className="block">{t("sy.emText")}<textarea name="lead" defaultValue={text.lead} rows={4} maxLength={2000} required className="input mt-1" /></label>
        <label className="block">{t("sy.emNotes")}<textarea name="notes" defaultValue={text.notes.join("\n")} rows={4} className="input mt-1" /></label>
        <label className="block">{t("sy.emButton")}<input name="button" defaultValue={text.button} maxLength={80} required className="input mt-1" /></label>
        <p className="text-xs text-slate-600">{t("sy.emHolders")} <span className="font-mono">{"{name} {code} {batch} {credential}"}</span></p>
        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={active} />{t("sy.emUse")}</label>
      </ActionForm>
      <button type="button" className="btn-ghost" disabled={pending} onClick={() => { const fd = new FormData(box.current!.querySelector("form")!); start(async () => setView(await previewCopyAction(fd))); }}>{t("sy.emPreview")}</button>
      {view && <div className="space-y-2"><p><b>{t("sy.emSubject")}:</b> {view.subject}</p><iframe title={t("sy.emPreview")} sandbox="" srcDoc={view.html} className="h-[32rem] w-full rounded-lg border border-slate-200 bg-white" /></div>}
    </div>
  );
}
