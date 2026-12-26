import Link from "next/link";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { UUID } from "@/lib/rpc-error";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { reportLeak, stepLeak } from "../actions";

type Leak = { id: string; code: string; title: string; description: string; source: string | null; found_on: string; severity: string; status: string; by: string | null; conclusion: string | null; outcome: string | null; items: { code: string; status: string; before: string; forms: number; sessions: number }[] };
type Effect = { code: string; submitted: string; test: boolean; total: number; score: number; leaked: number; leaked_right: number; score_without: number; total_without: number };

export default async function Leaks({ searchParams }: { searchParams: Promise<{ xem?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [{ xem }, { t, locale }, { data, error }] = await Promise.all([searchParams, getT(), readRpc<Leak[]>("app_leak_list")]);
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const effect = xem && UUID.test(xem) ? await readRpc<Effect[]>("app_leak_effect", { p_id: xem }) : null;
  const security = hasAnyRole(user, ["SECURITY_REVIEWER"]), board = hasAnyRole(user, ["EXAM_BOARD", "PRODUCT_OWNER"]);
  const scale = (a: number, b: number) => (b ? Math.round((a * 1300) / b) / 10 : 0);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.lk.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.lk.lead")}</p></div>
        <Modal label={t("acad.lk.report")} title={t("acad.lk.report")} danger><ActionForm action={reportLeak} submit={t("desk.save")}>
          <Field label={t("acad.lk.name")} name="title" required /><Area label={t("acad.lk.codes")} name="codes" required rows={2} hint={t("acad.lk.codesHint")} /><Area label={t("acad.lk.what")} name="description" required /><Field label={t("acad.lk.source")} name="source" />
          <div className="grid grid-cols-2 gap-3"><Field label={t("acad.lk.found")} name="found_on" type="date" /><Choice label={t("acad.lk.severity")} name="severity" options={["HIGH", "MEDIUM", "LOW"].map((x) => ({ value: x, label: t(`acad.lk.sev.${x}` as MessageKey) }))} /></div>
        </ActionForm></Modal></div>
      {!data.length && <p className="card text-sm text-slate-600">{t("acad.lk.empty")}</p>}
      {data.map((l) => (
        <article key={l.id} className="card space-y-3 text-sm">
          <p><b>{l.title}</b> <span className="badge">{t(`acad.lk.sev.${l.severity}` as MessageKey)}</span> <span className="badge">{t(`acad.lk.st.${l.status}` as MessageKey)}</span></p>
          <p className="text-xs text-slate-500">{l.code} · {l.found_on} · {l.by} {l.source && `· ${l.source}`}</p><p>{l.description}</p>
          <ul className="space-y-1">{l.items.map((i) => <li key={i.code}><Link className="underline" href={`/quan-tri/kho-cau/soan?code=${encodeURIComponent(i.code)}`}>{i.code}</Link> <span className="badge">{t(`adm.stage.${i.status}` as MessageKey)}</span> <span className="text-xs text-slate-600">{t("acad.lk.reach", { f: i.forms, s: i.sessions })}</span></li>)}</ul>
          {l.conclusion && <p><b>{t(`acad.lk.out.${l.outcome}` as MessageKey)}</b>: {l.conclusion}</p>}
          <div className="flex flex-wrap items-center gap-4">
            <Link className="text-xs underline" href={`?xem=${l.id}`}>{t("acad.lk.effect")}</Link>
            {l.status === "OPEN" && security && <Modal label={t("acad.lk.contain")} title={l.code} danger><p>{t("acad.lk.containHint")}</p><ActionForm action={stepLeak} submit={t("acad.lk.contain")}><Hidden id={l.id} to="CONTAINED" /><Area label={t("desk.reason")} name="note" required /></ActionForm></Modal>}
            {l.status === "OPEN" && !security && <span className="text-xs text-amber-800">{t("acad.lk.needSecurity")}</span>}
            {l.status === "CONTAINED" && board && <Modal label={t("acad.lk.close")} title={l.code}><ActionForm action={stepLeak} submit={t("acad.lk.close")}><Hidden id={l.id} to="CLOSED" /><Choice label={t("acad.lk.outcome")} name="outcome" options={["KEEP_RESULTS", "REMOVE_ITEMS", "RETEST"].map((x) => ({ value: x, label: t(`acad.lk.out.${x}` as MessageKey) }))} /><Area label={t("acad.lk.conclusion")} name="note" required /></ActionForm></Modal>}
          </div>
          {xem === l.id && effect?.error && <p className="text-red-700">{effect.error}</p>}
          {xem === l.id && effect?.data && (!effect.data.length ? <p>{t("acad.lk.noPaper")}</p> : (
            <div className="overflow-x-auto"><p className="mb-2 text-xs text-slate-600">{t("acad.lk.effectHint")}</p>
              <table className="tbl"><thead><tr><th>{t("acad.lk.paper")}</th><th>{t("acad.lk.leaked")}</th><th>{t("acad.lk.score")}</th><th>{t("acad.lk.without")}</th><th>{t("acad.lk.change")}</th></tr></thead>
                <tbody>{effect.data.map((e) => { const a = scale(e.score, e.total), b = scale(e.score_without, e.total_without); return <tr key={e.code}><td>{e.code}{e.test && <span className="badge ml-1">{t("acad.lk.trial")}</span>}<div className="text-xs text-slate-500">{new Date(e.submitted).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" })}</div></td><td>{e.leaked_right}/{e.leaked}</td><td className="tabular-nums">{a}</td><td className="tabular-nums">{b}</td><td className="tabular-nums">{b - a > 0 ? "+" : ""}{Math.round((b - a) * 10) / 10}</td></tr>; })}</tbody></table>
            </div>))}
        </article>
      ))}
    </div>
  );
}
