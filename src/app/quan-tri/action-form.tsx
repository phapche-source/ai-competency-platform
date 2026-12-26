"use client";
import { useEffect, useRef, useState } from "react";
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
  const [state, setState] = useState<ActionResult | null>(null);
  const [pending, setPending] = useState(false);
  // The content is a new object every time the server sends this page again.
  const shown = useRef(children);
  useEffect(() => { shown.current = children; }, [children]);
  return (
    <form id={id} className={className} onSubmit={async (e) => {
      e.preventDefault();
      if (confirm && !window.confirm(confirm)) return;
      const form = e.currentTarget;
      const data = new FormData(form);
      const before = shown.current;
      setPending(true);
      const r = await action(data).catch(() => ({ error: t("common.error") }) as ActionResult);
      setPending(false);
      setState(r);
      if (r.ok) onDone?.();
      // About one time in three on long pages the browser receives the refreshed page but never shows it (Next 15.5).
      // The change is saved, so load the page again rather than leave old content on screen.
      if (r.refreshed) setTimeout(() => { if (shown.current === before && document.contains(form)) window.location.reload(); }, 1200);
    }}>
      {children}
      {state && <p role="status" className={`rounded-lg px-3 py-2 text-sm ${state.error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{state.error ?? state.ok}</p>}
      {submit && <button className={ghost ? "btn-ghost disabled:opacity-50" : "btn"} disabled={pending || disabled}>{pending ? t("desk.working") : submit}</button>}
    </form>
  );
}
