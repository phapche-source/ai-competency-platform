import Link from "next/link";
import { notFound } from "next/navigation";
import { CHECKIN_ROLES, requireRole } from "@/lib/auth";
import { formatExamDate } from "@/lib/booking/types";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { UUID } from "@/lib/rpc-error";
import { eventName, type WatchRow } from "../../../giam-sat/shared";
import { REPORT_KEYS, type Board, type Person, type Report } from "../../shared";
import { DossierTools } from "./tools";

type Dossier = {
  slot: { code: string; date: string; start: string; end: string; center: string; address: string | null }; made_at: string; made_by: string | null; report: Report; settings: NonNullable<Board["settings"]> | null;
  staff: { name: string; duty: Board["staff"][number]["duty"] }[];
  people: (Pick<Person, "name" | "code" | "framework" | "kind" | "room" | "identity" | "checked_in_at" | "attendance" | "session_code"> & { seat: number | null; status: Person["session_status"]; started_at: string | null; submitted_at: string | null; signal: WatchRow["signal"] | null })[];
  timeline: { at: string; code: string | null; kind: string; text: string | null; by: string | null }[]; alerts: { type: string; severity: string; n: number }[];
};

/** The full record of one exam session for printing or keeping. Each opening is written to the audit log. */
export default async function DossierPage({ params }: { params: Promise<{ slotId: string }> }) {
  await requireRole(CHECKIN_ROLES);
  const { slotId } = await params;
  if (!UUID.test(slotId)) notFound();
  const [{ t, locale }, r] = await Promise.all([getT(), readRpc<Dossier>("app_slot_dossier", { p_slot: slotId })]);
  if (r.error !== undefined) return <p className="card text-red-700">{r.error}</p>;
  const d = r.data;
  const time = (v: string | null) => (v ? new Date(v).toLocaleTimeString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" }) : "");
  const what = (k: string) => { const key = `ew.tl.${k}` as "ew.tl.NOTE"; const v = t(key); return v === key ? k : v; };
  const head = [t("eo.seat"), t("eo.people"), t("ew.dsCode"), t("ew.dsPart"), t("ci.nav"), t("ew.dsAtt"), t("ew.dsStart"), t("ew.dsEnd"), t("ew.signal")];
  const rows = d.people.map((p) => [p.seat ? `${p.seat}${p.room ? `, ${p.room}` : ""}` : "", p.name, [p.code, p.session_code].filter(Boolean).join(" / "), `${p.framework ?? ""} ${t(`eo.kind.${p.kind}`)}`, `${t(`eo.id.${p.identity}`)} ${time(p.checked_in_at)}`,
    p.attendance ? t(`eo.att.${p.attendance}`) : "", time(p.started_at), time(p.submitted_at), p.signal ? t("ew.alertCount", { c: p.signal.critical, w: p.signal.warning }) : ""]);
  return (
    <div className="space-y-5 text-sm">
      <Link href={`/quan-tri/dieu-hanh/${slotId}`} className="text-[var(--brand)] underline print:hidden">{t("eo.back")}</Link>
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{t("ew.dsTitle")}</h1>
        <p>{d.slot.start} – {d.slot.end} · {formatExamDate(d.slot.date, locale)} · {d.slot.center}{d.slot.address ? `, ${d.slot.address}` : ""} · <span className="font-mono text-xs">{d.slot.code}</span></p>
        <p className="text-slate-600">{t("ew.dsMade", { name: d.made_by ?? "", at: new Date(d.made_at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) })}</p>
      </header>
      <DossierTools name={`ho-so-ca-thi-${d.slot.code}.csv`} rows={[head, ...rows]} />
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">{REPORT_KEYS.map((k) => <div key={k} className="rounded-lg bg-slate-50 px-3 py-2"><dt className="text-xs text-slate-600">{t(`eo.rep.${k}`)}</dt><dd className="text-lg font-semibold tabular-nums">{d.report[k]}</dd></div>)}</dl>
      <section className="card space-y-2"><h2 className="font-semibold">{t("eo.staffTitle")}</h2>{d.staff.length ? <p>{d.staff.map((s) => `${s.name} (${t(`eo.dutyOpt.${s.duty}`)})`).join(", ")}</p> : <p className="text-slate-600">{t("ew.dsNoStaff")}</p>}
        {d.settings?.resources && <p>{t("live.resources")}: {d.settings.resources}</p>}{d.settings?.instructions && <p className="whitespace-pre-line">{d.settings.instructions}</p>}{d.settings?.close_note && <p>{t("eo.closeNote")}: {d.settings.close_note}</p>}</section>
      <section className="space-y-2"><h2 className="font-semibold">{t("eo.listTitle", { n: rows.length })}</h2>
        <div className="overflow-x-auto"><table className="tbl"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((c, i) => <tr key={i}>{c.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody></table></div></section>
      {d.alerts.length > 0 && <section className="card space-y-2"><h2 className="font-semibold">{t("ew.alerts")}</h2><ul>{d.alerts.map((a) => <li key={a.type + a.severity}>{eventName(t, a.type)}: {a.n}</li>)}</ul></section>}
      <section className="card space-y-2"><h2 className="font-semibold">{t("ew.diary")}</h2>{d.timeline.length ? <ol className="space-y-1">{d.timeline.map((x, i) => <li key={i}><span className="font-mono text-xs text-slate-500">{time(x.at)}</span> <b>{what(x.kind)}</b>{x.code ? ` ${x.code}` : ""}{x.text ? `: ${x.text === "AUTO_REMINDER" ? t("live.autoReminder") : x.text}` : ""}{x.by && <span className="text-slate-500"> ({x.by})</span>}</li>)}</ol> : <p className="text-slate-600">{t("ew.dsNoLog")}</p>}</section>
      <div className="hidden grid-cols-2 gap-8 pt-10 text-center print:grid"><p>{t("eo.dutyOpt.PROCTOR")}</p><p>{t("eo.dutyOpt.LEAD")}</p></div>
    </div>
  );
}
