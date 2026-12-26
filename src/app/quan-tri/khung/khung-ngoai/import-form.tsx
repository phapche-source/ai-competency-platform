"use client";
import { useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { importRequirements, type ImportCheck } from "../actions";

/** Check an Excel file first, then write the valid rows. */
export function ImportForm({ code }: { code: string }) {
  const { t } = useT();
  const form = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<ImportCheck | null>(null);
  const [pending, start] = useTransition();
  const run = (commit: boolean) => {
    const data = new FormData(form.current!);
    if (commit) data.set("commit", "1");
    start(async () => setState(await importRequirements(data).catch(() => ({ error: t("common.error") }))));
  };
  const bad = state?.rows?.filter((r) => !r.valid) ?? [];
  return (
    <form ref={form} className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(false); }}>
      <input type="hidden" name="framework_code" value={code} />
      <p className="text-xs text-slate-600">{t("acad.ext.importHint")}</p>
      <input type="file" name="file" accept=".xlsx" required aria-label={t("acad.ext.import")} onChange={() => setState(null)} />
      <div className="flex gap-2">
        <button className="btn-ghost" disabled={pending}>{pending ? t("desk.working") : t("acad.ext.checkFile")}</button>
        {!!state?.valid && <button type="button" className="btn" disabled={pending} onClick={() => run(true)}>{t("acad.ext.commit", { n: state.valid })}</button>}
      </div>
      {state?.error && <p role="alert" className="text-red-700">{state.error}</p>}
      {state?.ok && <p role="status" className="text-emerald-800">{state.ok}</p>}
      {state?.rows && <p role="status">{t("acad.ext.checked", { n: state.total ?? 0, v: state.valid ?? 0 })}</p>}
      {bad.length > 0 && <ul className="max-h-60 space-y-1 overflow-y-auto text-xs text-red-700">{bad.slice(0, 100).map((r) => <li key={r.row_number}>{t("acad.ext.row", { n: r.row_number + 1 })} {r.requirement_code}: {r.errors.map((e) => t(`acad.ext.err.${e}` as Parameters<typeof t>[0])).join(", ")}</li>)}</ul>}
    </form>
  );
}
