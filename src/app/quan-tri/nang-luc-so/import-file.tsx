"use client";
import { useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { ImportCheck } from "./shared";

/** Excel upload in two steps: check, then save the same file. `partial` = good rows may be saved while others are wrong. */
export function ImportFile({ action, hidden, template, partial = false }: {
  action: (f: FormData) => Promise<{ error?: string; check?: ImportCheck }>; hidden: Record<string, string>; template: string; partial?: boolean;
}) {
  const { t } = useT();
  const form = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<{ error?: string; check?: ImportCheck } | null>(null);
  const [pending, start] = useTransition();
  const send = (commit: boolean) => {
    if (!form.current?.reportValidity()) return;
    const fd = new FormData(form.current);
    if (commit) fd.set("commit", "1");
    start(async () => setState(await action(fd).catch(() => ({ error: t("common.error") }))));
  };
  const c = state?.check;
  const good = c ? c.total - c.bad : 0;
  return (
    <form ref={form} className="space-y-3 text-sm" onSubmit={(e) => { e.preventDefault(); send(false); }}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {/* A new file clears the old answer, so what is saved is always what was checked. */}
      <label className="block">{t("nlm.file")}<input name="file" type="file" accept=".xlsx" required className="mt-1 block" onChange={() => setState(null)} /></label>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" disabled={pending}>{pending ? t("desk.working") : t("nlm.check")}</button>
        <a className="text-[var(--brand)] underline" href={template}>{t("nlm.template")}</a>
      </div>
      {state?.error && <p role="status" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{state.error}</p>}
      {c && (c.saved ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">{t("nlm.imported", { n: good })}</p> : (
        <div role="status" className="space-y-2">
          <p className="font-medium">{t("nlm.counts", { total: c.total, bad: c.bad })}</p>
          {c.errors.length > 0 && <ul className="max-h-60 list-disc overflow-y-auto pl-5 text-red-700">{c.errors.map((e) => <li key={e.row}>{t("nlm.rowBad", { n: e.row, msg: e.error })}</li>)}</ul>}
          {good > 0 && (partial || !c.bad) ? <button type="button" className="btn" disabled={pending} onClick={() => send(true)}>{t("nlm.importDo", { n: good })}</button> : <p>{t("nlm.fixFirst")}</p>}
        </div>
      ))}
    </form>
  );
}
