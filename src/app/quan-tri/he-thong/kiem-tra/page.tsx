import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { runChecksAction, saveGapAction } from "../actions";
import { CHECK_ROLES, GAP_STATUS, type CheckRun, type Gap } from "../shared";

const TONE = { SUPPORTED: "green", CONFIGURABLE: "amber", NEEDS_EXTENSION: "amber", BLOCKED: "red" } as const;

export default async function Page() {
  await requireRole(CHECK_ROLES);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const [checks, gaps] = await Promise.all([supabase.rpc("app_architecture_check", { p_run: false }), supabase.rpc("vthrive_requirement_gap_list")]);
  const error = checks.error ?? gaps.error;
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const runs = checks.data as CheckRun[], rows = (gaps.data as { rows: Gap[] }).rows;
  const last = runs[0];
  const gapForm = (g?: Gap) => (
    <ActionForm action={saveGapAction} submit={t("sx.save")}>
      {g ? <input type="hidden" name="id" value={g.id} /> : <label className="block">{t("sy.rfCode")}<input name="requirement_code" required maxLength={60} className="input mt-1" /></label>}
      <label className="block">{t("sy.gpWhat")}<input name="requirement_title" required defaultValue={g?.requirement_title} className="input mt-1" /></label>
      <label className="block">{t("sx.icDetail")}<textarea name="requirement_detail" rows={2} defaultValue={g?.requirement_detail ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sx.status")}<select name="status" defaultValue={g?.status ?? "NEEDS_EXTENSION"} className="input mt-1">{GAP_STATUS.map((s) => <option key={s} value={s}>{t(`sy.gp.${s}`)}</option>)}</select></label>
      <label className="block">{t("sy.gpScreen")}<input name="screen_path" defaultValue={g?.screen_path ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sy.gpModule")}<input name="module_or_table" defaultValue={g?.module_or_table ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sy.gpEvidence")}<input name="evidence_ref" defaultValue={g?.evidence_ref ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sx.note")}<textarea name="notes" rows={2} defaultValue={g?.notes ?? ""} className="input mt-1" /></label>
    </ActionForm>
  );
  return (
    <div className="space-y-6">
      <PageHead title={t("sy.ckTitle")} lead={t("sy.ckLead")} />
      <section className="card space-y-4 text-sm">
        <ActionForm action={runChecksAction} submit={t("sy.ckRun")} />
        {last && <p>{t("sy.ckLast", { date: whenVn(last.at, locale), by: last.by ?? "", n: last.passed, all: last.total })}</p>}
        <table className="tbl"><tbody>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
          const c = last?.results.find((x) => x.n === n);
          return <tr key={n}><td>{n}</td><td>{t(`sy.ck.c${n}` as MessageKey)}{c && !c.ok && <div className="mt-1 text-xs text-red-700">{t(`sy.fix.c${n}` as MessageKey)}<div className="break-words font-mono text-slate-500">{c.found?.slice(0, 20).join(", ")}</div></div>}</td><td>{c && <Badge tone={c.ok ? "green" : "red"}>{t(c.ok ? "sy.ckOk" : "sy.ckBad")}</Badge>}</td></tr>;
        })}</tbody></table>
        {runs.length > 1 && <details><summary className="cursor-pointer">{t("sy.ckHistory")}</summary><ul className="mt-2 space-y-1">{runs.map((r) => <li key={r.id}>{whenVn(r.at, locale)} · {r.by} · {r.passed}/{r.total}</li>)}</ul></details>}
      </section>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{t("sy.gpTitle")}</h2><p className="max-w-3xl text-sm text-slate-600">{t("sy.gpLead")}</p></div><div className="flex items-center gap-4"><a className="btn-ghost" href="/quan-tri/he-thong/kiem-tra/csv">{t("sx.export")}</a><Modal label={t("sy.rfAdd")} title={t("sy.gpTitle")}>{gapForm()}</Modal></div></div>
      <Table empty={!rows.length && t("sx.none")} head={[t("sy.rfCode"), t("sy.gpWhat"), t("sy.gpScreen"), t("sx.status"), ""]}>
        {rows.map((g) => <tr key={g.id}><td className="whitespace-nowrap font-mono text-xs">{g.requirement_code}</td><td>{g.requirement_title}{g.notes && <div className="text-xs text-slate-500">{g.notes}</div>}</td><td className="font-mono text-xs">{g.screen_path}</td><td><Badge tone={TONE[g.status]}>{t(`sy.gp.${g.status}`)}</Badge></td><td><Modal label={t("sx.edit")} title={g.requirement_code}>{gapForm(g)}</Modal></td></tr>)}
      </Table>
    </div>
  );
}
