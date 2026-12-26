"use client";
import { useRef } from "react";
import { useT } from "@/i18n/client";

/** A button that opens its children in a dialog. `onClose` runs whenever the dialog closes. */
export function Modal({ label, title, onClose, danger, children }: { label: string; title: string; onClose?: () => void; danger?: boolean; children: React.ReactNode }) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={`text-xs underline ${danger ? "text-red-700" : "text-slate-600"}`} onClick={() => ref.current?.showModal()}>{label}</button>
      <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] whitespace-normal rounded-2xl p-0 text-left text-sm shadow-xl backdrop:bg-slate-900/40">
        <div className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base font-semibold">{title}</h2>
            <button type="button" className="text-slate-500 underline" onClick={() => ref.current?.close()}>{t("desk.close")}</button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
