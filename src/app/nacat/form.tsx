"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { Call } from "@/lib/nacat/types";
import type { ActionResult } from "@/lib/rpc-error";
import { runNacat } from "./actions";

/**
 * Reads a form into the arguments of a nacato_* function: fields named p_… are arguments, all others go into
 * the "p" payload. A checkbox is true/false; checkboxes named "x[]" make a list; date-times are Vietnam time.
 */
export function readForm(form: HTMLFormElement, args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...args };
  const p: Record<string, unknown> = { ...((args.p as object) ?? {}) };
  let payload = "p" in args;
  for (const el of Array.from(form.elements)) {
    const f = el as HTMLInputElement;
    if (!f.name || f.disabled || f.type === "file" || (f.type === "radio" && !f.checked)) continue;
    const list = f.name.endsWith("[]");
    const key = list ? f.name.slice(0, -2) : f.name;
    const into = key.startsWith("p_") ? out : ((payload = true), p);
    if (list) into[key] = [...((into[key] as string[]) ?? []), ...(f.checked ? [f.value] : [])];
    else into[key] = f.type === "checkbox" ? f.checked : f.type === "datetime-local" ? (f.value ? `${f.value}:00+07:00` : "") : f.value.trim() || (key.startsWith("p_") ? null : "");
  }
  if (payload) out.p = p;
  return out;
}

export function RpcForm({ fn, args = {}, submit, ghost, confirm, goTo, reset, className = "space-y-3", children }: {
  fn: Call; args?: Record<string, unknown>; submit: string; ghost?: boolean; confirm?: string;
  /** Address to open after success; {id} is replaced by what the function returned. */
  goTo?: string; reset?: boolean; className?: string; children?: React.ReactNode;
}) {
  const { t } = useT();
  const router = useRouter();
  const [state, setState] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className={className} onSubmit={(e) => {
      e.preventDefault();
      if (confirm && !window.confirm(confirm)) return;
      const form = e.currentTarget;
      const data = readForm(form, args);
      start(async () => {
        const r = await runNacat(fn, data).catch(() => ({ error: t("common.error") }) as ActionResult & { data?: unknown });
        setState(r);
        if (r.error) return;
        if (reset) form.reset();
        if (goTo) router.push(goTo.replace("{id}", String(r.data ?? "")));
      });
    }}>
      {children}
      {state && <p role="status" className={`rounded-lg px-3 py-2 text-sm ${state.error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{state.error ?? state.ok}</p>}
      <button className={`${ghost ? "btn-ghost" : "btn"} disabled:opacity-50`} disabled={pending}>{pending ? t("desk.working") : submit}</button>
    </form>
  );
}

/** A folded block that stays as the person left it when the page refreshes after saving. */
export function Fold({ title, open: first, children }: { title: React.ReactNode; open?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(!!first);
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-[var(--navy)]">
        <span className="min-w-0">{title}</span><span aria-hidden className="text-slate-400">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="border-t border-slate-100 p-4">{children}</div>}
    </div>
  );
}

export function PrintButton({ label }: { label: string }) {
  return <button type="button" className="btn print:hidden" onClick={() => window.print()}>{label}</button>;
}
