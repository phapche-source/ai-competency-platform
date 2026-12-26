"use client";
import { useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { importItems, type ImportView } from "../actions";

/** New items go straight to a batch that waits for approval; changed items are compared on screen first. */
export function ItemImport({ competencies }: { competencies: { value: string; label: string }[] }) {
  const { t } = useT();
  const ref = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState("NEW");
  const [view, setView] = useState<ImportView | null>(null);
  const [pending, start] = useTransition();
  const run = (commit: boolean) => { const f = new FormData(ref.current!); if (commit) f.set("commit", "1"); start(async () => setView(await importItems(f).catch(() => ({ error: t("common.error") })))); };
  const ready = view?.diff ? view.diff.filter((d) => !d.error).length : 0;
  return (
    <form ref={ref} className="card space-y-3 text-sm" onSubmit={(e) => { e.preventDefault(); run(false); }}>
      <label className="block">{t("acad.im.what")}<select name="kind" className="input mt-1" value={kind} onChange={(e) => { setKind(e.target.value); setView(null); }}><option value="NEW">{t("acad.im.kind.NEW")}</option><option value="UPDATE">{t("acad.im.kind.UPDATE")}</option></select></label>
      <p className="text-xs text-slate-600">{t(kind === "NEW" ? "acad.im.hintNew" : "acad.im.hintUpdate")} <a className="underline" href="/quan-tri/kho-cau/xuat/tep?mau=1">{t("acad.im.sample")}</a></p>
      <input type="file" name="file" required accept={kind === "NEW" ? ".xlsx,.zip,.xml,.json" : ".xlsx"} aria-label={t("acad.src.file")} onChange={() => setView(null)} />
      {kind === "NEW" && (
        <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="mb-1 text-xs text-slate-600">{t("acad.im.defaults")}</legend>
          <label>{t("adm.population")}<select name="f" className="input mt-1"><option value="">—</option>{["F1", "F2", "F3", "F4", "F5", "F6"].map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>{t("acad.competency")}<select name="c" className="input mt-1"><option value="">—</option>{competencies.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
          <label>{t("acad.level")}<select name="l" className="input mt-1"><option value="">—</option>{[1, 2, 3, 4, 5].map((x) => <option key={x} value={x}>L{x}</option>)}</select></label>
          <label className="sm:col-span-3">{t("acad.bk.license")}<input name="license" className="input mt-1" required /></label>
        </fieldset>
      )}
      <button className="btn" disabled={pending}>{pending ? t("desk.working") : t(kind === "NEW" ? "acad.im.send" : "acad.im.compare")}</button>
      {view?.error && <p role="alert" className="text-red-700">{view.error}</p>}
      {view?.ok && <p role="status" className="text-emerald-800">{view.ok}</p>}
      {!!view?.rows?.length && <ul className="max-h-72 space-y-1 overflow-y-auto text-xs text-red-700">{view.rows.map((r, i) => <li key={i}><b>{r.code || `#${i + 1}`}</b> {r.text}: {r.errors.join(" ")}</li>)}</ul>}
      {view?.diff && (
        <div className="space-y-3" role="status"><p>{t("acad.im.diff", { n: view.diff.length, m: ready })}</p>
          <ul className="max-h-[32rem] space-y-3 overflow-y-auto">{view.diff.map((d) => <li key={d.code} className="rounded-lg border border-slate-200 p-3"><b>{d.code}</b>{d.error && <span className="text-red-700"> {d.error}</span>}{d.changes.map((c) => <div key={c.column} className="mt-1 grid gap-2 text-xs sm:grid-cols-[7rem_1fr_1fr]"><span className="text-slate-500">{c.column}</span><del className="bg-red-50">{c.before || "—"}</del><ins className="bg-emerald-50 no-underline">{c.after || "—"}</ins></div>)}</li>)}</ul>
          {ready > 0 && !view.error && <button type="button" className="btn" disabled={pending} onClick={() => run(true)}>{t("acad.im.sendDiff", { n: ready })}</button>}
        </div>
      )}
    </form>
  );
}
