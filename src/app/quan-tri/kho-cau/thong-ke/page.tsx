import Link from "next/link";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { pickLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { loadFramework } from "@/lib/framework";
import { ActionForm } from "../../action-form";
import { Hidden } from "../../fields";
import { saveTargets } from "../actions";

type Counts = Record<string, number>;
type Stats = { status: Counts; type: Counts; difficulty: Counts; source: Counts; used: number; anchors: number; legal: number; cells: { c: string; l: number; n: number; ready: number }[]; targets: { c: string; l: number; t: number }[] };
const FS = ["F1", "F2", "F3", "F4", "F5", "F6"], LEVELS = [1, 2, 3, 4, 5];

export default async function BankStats({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t, locale }, fw] = await Promise.all([searchParams, getT(), loadFramework()]);
  const f = FS.includes(sp.f ?? "") ? sp.f! : "F1";
  const { data: s, error } = await readRpc<Stats>("app_bank_stats", { p_f: f });
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const canEdit = hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "BLUEPRINT_OWNER"]);
  const groups: [string, Counts, (k: string) => string][] = [
    [t("acad.status"), s.status, (k) => t(`adm.stage.${k}` as MessageKey)], [t("acad.bk.type"), s.type, (k) => t(`acad.type.${k}` as MessageKey)],
    [t("acad.bk.difficulty"), s.difficulty, (k) => t(`acad.diff.${k}` as MessageKey)], [t("acad.stat.source"), s.source, (k) => t(`acad.stat.src.${k}` as MessageKey)],
  ];
  const total = Object.values(s.status).reduce((a, b) => a + b, 0), target = s.targets.reduce((a, b) => a + b.t, 0), ready = s.cells.reduce((a, b) => a + b.ready, 0);
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.stat.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.stat.lead")}</p></div>
      <nav className="flex flex-wrap gap-2">{FS.map((x) => <Link key={x} href={`?f=${x}`} className={x === f ? "btn" : "btn-ghost"}>{x}</Link>)}</nav>
      <p className="card text-sm">{t("acad.stat.sum", { n: total, r: ready, t: target, u: s.used, a: s.anchors, g: s.legal })}</p>
      <div className="grid gap-4 md:grid-cols-2">
        {groups.map(([name, counts, label]) => {
          const max = Math.max(1, ...Object.values(counts));
          return (
            <section key={name} className="card space-y-2 text-sm"><h2 className="font-semibold">{name}</h2>
              {Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => <div key={k} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-2"><span className="text-xs">{label(k)}</span><span className="h-2 rounded bg-slate-100"><span className="block h-2 rounded bg-[var(--brand)]" style={{ width: `${(n / max) * 100}%` }} /></span><span className="text-right tabular-nums">{n}</span></div>)}
            </section>
          );
        })}
      </div>
      <section className="card overflow-x-auto">
        <h2 className="mb-1 font-semibold">{t("acad.stat.targets")}</h2><p className="mb-3 text-xs text-slate-600">{t("acad.stat.targetsHint")}</p>
        <ActionForm action={saveTargets} submit={canEdit ? t("acad.stat.save") : undefined}>
          <Hidden f={f} />
          <table className="tbl"><thead><tr><th>{t("acad.competency")}</th>{LEVELS.map((l) => <th key={l}>L{l}</th>)}</tr></thead>
            <tbody>{fw.competencies.map((c) => <tr key={c.code}><td><b>{c.code}</b> {pickLang(c.name, locale)}</td>{LEVELS.map((l) => {
              const have = s.cells.find((x) => x.c === c.code && x.l === l)?.ready ?? 0, goal = s.targets.find((x) => x.c === c.code && x.l === l)?.t;
              return <td key={l} className={goal === undefined ? "" : have >= goal ? "bg-emerald-50" : "bg-amber-50"}><span className="tabular-nums">{have}</span>{canEdit ? <> / <input name={`t:${c.code}:${l}`} type="number" min={0} max={5000} defaultValue={goal} aria-label={`${c.code} L${l}`} className="w-16 rounded border border-slate-300 px-1 py-0.5 tabular-nums" /></> : goal !== undefined && ` / ${goal}`}</td>;
            })}</tr>)}</tbody></table>
        </ActionForm>
      </section>
    </div>
  );
}
