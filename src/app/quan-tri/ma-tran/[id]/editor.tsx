"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { saveBlueprint, type Cell } from "../actions";
import { DIFFS, DOMAINS, LEVELS } from "../shared";

/** The matrix: domain by level, one number for each difficulty. Totals follow while typing. */
export function BlueprintEditor({ bp, cells, editable }: { bp: { id: string; title: string; total: number; minutes: number }; cells: Cell[]; editable: boolean }) {
  const { t } = useT();
  const [head, setHead] = useState(bp);
  const [grid, setGrid] = useState<Record<string, number>>(() => { const g: Record<string, number> = {}; for (const c of cells) g[`${c.dom}|${c.l}|${c.d}`] = (g[`${c.dom}|${c.l}|${c.d}`] ?? 0) + c.n; return g; });
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const diffs = cells.some((c) => c.d === "") ? [...DIFFS, ""] : DIFFS;
  const sum = (f: (dom: string, l: string, d: string) => boolean) => Object.entries(grid).reduce((a, [k, n]) => { const [dom, l, d] = k.split("|"); return a + (f(dom, l, d) ? n : 0); }, 0);
  const total = sum(() => true), name = (d: string) => (d ? t(`acad.diff.${d}` as MessageKey) : t("acad.bp.anyDiff"));
  return (
    <form className="card space-y-4 text-sm" onSubmit={(e) => { e.preventDefault(); start(async () => {
      const out: Cell[] = Object.entries(grid).filter(([, n]) => n > 0).map(([k, n]) => { const [dom, l, d] = k.split("|"); return { dom, l: Number(l), d, n, a: cells.find((c) => c.dom === dom && c.l === Number(l) && c.d === d)?.a ?? 0 }; });
      setMsg(await saveBlueprint(head, out, reason).catch(() => ({ error: t("common.error") })));
    }); }}>
      <fieldset disabled={!editable || pending} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem_9rem]">
          <label>{t("acad.bp.name")}<input name="title" className="input mt-1" value={head.title} onChange={(e) => setHead({ ...head, title: e.target.value })} /></label>
          <label>{t("acad.bp.total")}<input name="total" type="number" min={1} max={500} className="input mt-1" value={head.total} onChange={(e) => setHead({ ...head, total: Number(e.target.value) })} /></label>
          <label>{t("acad.bp.minutes")}<input name="minutes" type="number" min={1} max={600} className="input mt-1" value={head.minutes} onChange={(e) => setHead({ ...head, minutes: Number(e.target.value) })} /></label>
        </div>
        <p className={total === head.total ? "text-emerald-800" : "text-amber-800"} aria-live="polite">{t("acad.bp.sum", { n: total, m: head.total })} · {diffs.map((d) => `${name(d)} ${sum((_, __, x) => x === d)}`).join(", ")} · {LEVELS.map((l) => `L${l} ${sum((_, x) => x === String(l))}`).join(", ")}</p>
        <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>{t("acad.bp.domain")}</th><th>{t("acad.bk.difficulty")}</th>{LEVELS.map((l) => <th key={l}>L{l}</th>)}<th>{t("acad.bp.rowSum")}</th></tr></thead>
          <tbody>{DOMAINS.flatMap((dom) => diffs.map((d, i) => (
            <tr key={dom + d} className={i === 0 ? "border-t-2 border-slate-200" : ""}><td>{i === 0 && <b>{dom} ({sum((x) => x === dom)})</b>}</td><td>{name(d)}</td>
              {LEVELS.map((l) => { const k = `${dom}|${l}|${d}`; return <td key={l}>{editable ? <input type="number" min={0} max={130} aria-label={`${dom} L${l} ${name(d)}`} className="w-14 rounded border border-slate-300 px-1 py-0.5 tabular-nums" value={grid[k] ?? 0} onChange={(e) => setGrid({ ...grid, [k]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /> : <span className="tabular-nums">{grid[k] ?? 0}</span>}</td>; })}
              <td className="tabular-nums">{sum((x, _, y) => x === dom && y === d)}</td></tr>
          )))}</tbody></table></div>
        {editable && <><label className="block">{t("desk.reason")} <span className="text-red-600">*</span><input name="reason" required className="input mt-1" value={reason} onChange={(e) => setReason(e.target.value)} /></label><button className="btn">{pending ? t("desk.working") : t("acad.bp.save")}</button></>}
      </fieldset>
      {msg && <p role="status" className={msg.error ? "text-red-700" : "text-emerald-800"}>{msg.error ?? msg.ok}</p>}
    </form>
  );
}
