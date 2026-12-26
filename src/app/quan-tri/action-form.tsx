"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/rpc-error";

/**
 * A form that calls a server action and shows its answer. Unlike `<form action>`, it keeps what the
 * person typed when the server refuses, so nothing has to be entered twice.
 */
export function ActionForm({ action, submit, ghost, disabled, confirm, onDone, className = "space-y-3", id, children }: {
  action: (form: FormData) => Promise<ActionResult>; submit?: string; ghost?: boolean; disabled?: boolean; confirm?: string;
  onDone?: () => void; className?: string; id?: string; children?: React.ReactNode;
}) {
  const { t } = useT();
  const label = t("desk.working");
  const busy = label === "desk.working" ? "…" : label; // pages outside the admin area do not load that section
  const [state, setState] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  return (
    <form id={id} className={className} onSubmit={(e) => {
      e.preventDefault();
      if (confirm && !window.confirm(confirm)) return;
      const data = new FormData(e.currentTarget);
      start(async () => {
        const r = await action(data).catch(() => ({ error: t("common.error") }) as ActionResult);
        setState(r);
        if (r.ok) onDone?.();
      });
    }}>
      {children}
      {state && <p role="status" className={`col-span-full break-words rounded-lg px-3 py-2 text-sm ${state.error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{state.error ?? state.ok}</p>}
      {submit && <button className={ghost ? "btn-ghost disabled:opacity-50" : "btn"} disabled={pending || disabled}>{pending ? busy : submit}</button>}
    </form>
  );
}
