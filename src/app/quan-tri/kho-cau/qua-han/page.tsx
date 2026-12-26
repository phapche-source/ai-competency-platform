import Link from "next/link";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { STAGES } from "@/lib/review/stages";
import { ActionForm } from "../../action-form";
import { Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { saveStageDays } from "../actions";

type Queue = { days: Record<string, number>; summary: { status: string; n: number; late: number; oldest: number }[]; rows: { code: string; status: string; f: string; c: string; due: string | null; waited: number; allowed: number; text: string; author: string | null }[] };

export default async function OverdueQueue({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [{ s }, { t }] = await Promise.all([searchParams, getT()]);
  const status = STAGES.includes(s ?? "") ? s! : null;
  const { data, error } = await readRpc<Queue>("app_bank_queue", { p_status: status });
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const canEdit = hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD"]), stage = (x: string) => t(`adm.stage.${x}` as MessageKey);
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.qu.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.qu.lead")}</p></div>
      <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>{t("acad.qu.step")}</th><th>{t("acad.qu.waiting")}</th><th>{t("acad.qu.late")}</th><th>{t("acad.qu.oldest")}</th><th>{t("acad.qu.allowed")}</th></tr></thead>
        <tbody>{STAGES.filter((x) => data.days[x] !== undefined).map((x) => { const r = data.summary.find((y) => y.status === x); return <tr key={x}><td>{r?.late ? <Link className="text-[var(--brand)] underline" href={`?s=${x}`}>{stage(x)}</Link> : stage(x)}</td><td>{r?.n ?? 0}</td><td className={r?.late ? "font-semibold text-red-700" : ""}>{r?.late ?? 0}</td><td>{r?.oldest ?? 0}</td><td>{data.days[x]} {canEdit && <Modal label={t("acad.edit")} title={stage(x)}><ActionForm action={saveStageDays} submit={t("desk.save")}><Hidden status={x} /><Field label={t("acad.qu.allowed")} name="days" type="number" min={1} max={365} value={data.days[x]} required /></ActionForm></Modal>}</td></tr>; })}</tbody></table></div>
      <h2 className="font-semibold">{t("acad.qu.list", { n: data.rows.length })}{status && <> · {stage(status)} <Link className="text-sm font-normal underline" href="?">{t("desk.all")}</Link></>}</h2>
      <ul className="space-y-2">{data.rows.map((r) => <li key={r.code} className="card !py-3 text-sm"><Link className="font-medium text-[var(--brand)]" href={`/quan-tri/duyet-cau/${encodeURIComponent(r.code)}`}>{r.code}</Link> <span className="badge">{stage(r.status)}</span> <span className="text-xs text-red-700">{t("acad.qu.waited", { n: r.waited, m: r.allowed })}</span>{r.due && <span className="text-xs"> · {t("acad.bk.due")} {r.due}</span>}<p className="text-slate-600">{r.text}</p><p className="text-xs text-slate-500">{r.f} · {r.c} · {r.author}</p></li>)}</ul>
    </div>
  );
}
