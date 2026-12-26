"use client";
import { useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { syncLearnersAction } from "../actions";
import type { SyncResult } from "../shared";

/** Two steps: check the file and show what would change, then save. Any change to the form clears the check. */
export function SyncForm({ org }: { org: string }) {
  const { t } = useT();
  const form = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<{ error?: string; result?: SyncResult }>({});
  const [pending, start] = useTransition();
  const run = (save: boolean) => { const fd = new FormData(form.current!); start(async () => setState(await syncLearnersAction(fd, save).catch(() => ({ error: t("common.error") })))); };
  const r = state.result;
  return (
    <form ref={form} className="space-y-3" onChange={() => setState({})} onSubmit={(e) => { e.preventDefault(); run(false); }}>
      <input type="hidden" name="org" value={org} />
      <input type="file" name="files" multiple accept=".csv,text/csv" required />
      <p className="text-xs text-slate-600">{t("ig.syncFiles")}</p>
      <label className="flex items-start gap-2"><input type="checkbox" name="full" className="mt-1" />{t("ig.syncFull")}</label>
      <button className="btn-ghost" disabled={pending}>{pending ? t("desk.working") : t("ig.syncCheck")}</button>
      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{state.error}</p>}
      {r && (
        <div role="status" className="space-y-2 rounded-lg bg-slate-50 p-3">
          <p className="font-semibold">{r.dry_run ? t("ig.syncWould") : t("ig.syncDone")}</p>
          <p>{t("ig.syncSum", { a: r.added, c: r.changed, u: r.unchanged, d: r.deactivated })}</p>
          {r.errors.length > 0 && <><p className="text-red-700">{t("ig.syncErrors", { n: r.errors.length })}</p><ul className="max-h-48 list-disc overflow-auto pl-5 text-xs">{r.errors.slice(0, 100).map((e) => <li key={e.row}>{t("ig.syncRow", { n: e.row })} {e.external_id}: {t(`ig.le.${e.error}` as MessageKey)}</li>)}</ul></>}
          {r.dry_run && r.added + r.changed + r.deactivated > 0 && <button type="button" className="btn" disabled={pending} onClick={() => run(true)}>{t("ig.syncSave")}</button>}
        </div>
      )}
    </form>
  );
}
