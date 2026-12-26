import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { UUID } from "@/lib/rpc-error";
import { DetailTools } from "../forms";
import { LEVEL, supportText, WATCH_VIEW, type Behavior, type WatchDetail } from "../shared";
import { Alerts, Photos, ReleaseFile } from "./tools";

export default async function ProctorSession({ params }: { params: Promise<{ sessionId: string }> }) {
  await requireRole(WATCH_VIEW);
  const { sessionId } = await params;
  if (!UUID.test(sessionId)) notFound();
  const [{ t, locale }, r] = await Promise.all([getT(), readRpc<WatchDetail>("app_watch_session", { p_session: sessionId })]);
  if (r.error !== undefined) return <p className="card text-red-700">{r.error}</p>;
  const s = r.data;
  const behavior = s.manager && s.part === "THEORY" && s.answered > 0 ? (await readRpc<Behavior>("app_session_behavior", { p_session: sessionId })).data : undefined;
  const at = (d: string) => new Date(d).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "medium" });
  const support = supportText(t, s.support);
  const diary = [
    ...s.messages.map((m) => ({ at: m.at, what: t(`ew.mk.${m.kind}`), text: m.body === "AUTO_REMINDER" ? t("live.autoReminder") : m.body, by: m.by, extra: m.kind !== "HELP" ? t(m.seen ? "ew.seen" : "ew.unseen") : "" })),
    ...s.notes.map((n) => ({ at: n.at, what: t("ew.note"), text: n.body, by: n.by, extra: "" })),
    ...s.history.map((h) => ({ at: h.at, what: h.kind === "PAUSE" ? t("ew.pause") : `${t("ew.extend")} (${t("ew.minN", { n: h.minutes ?? 0 })})`, text: h.reason, by: h.by, extra: [t(`ew.holdSt.${h.status}`), h.decided_by, h.note].filter(Boolean).join(", ") })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <div className="space-y-5">
      <Link href="/quan-tri/giam-sat" className="text-sm text-[var(--brand)] underline">{t("admin.pdBack")}</Link>
      <section className="card space-y-3 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h1 className="text-xl font-bold">{s.name ?? s.code}</h1><p className="text-slate-600"><span className="font-mono text-xs">{s.code}</span> · {s.population}{s.level ? ` ${s.level}` : ""} · {t(`eo.kind.${s.part}`)}{s.seat ? ` · ${t("eo.seat")} ${s.seat}` : ""}{s.test_only ? ` · ${t("ew.trial")}` : ""}</p></div>
          <span className={`rounded px-2 py-1 text-xs ${LEVEL[s.signal.level]}`}>{t(`ew.level.${s.signal.level}`)}</span>
        </div>
        <p>{t("ew.progress", { a: s.answered, b: s.total })}{s.started_at && ` · ${t("ew.from", { at: at(s.started_at) })}`}{s.submitted_at ? ` · ${t("ew.until", { at: at(s.submitted_at) })}` : s.deadline ? ` · ${t("ew.due", { at: at(s.deadline) })}` : ""}</p>
        {s.paused_at && <p className="font-medium text-amber-800">{t("ew.isPaused")}</p>}
        {support && <p className="text-amber-800">{t("eo.support", { note: support })}</p>}
        <p className="text-xs text-slate-600">{t("ew.signalNote")}</p>
        {s.status === "in_progress" && <DetailTools s={s} manager={s.manager} />}
      </section>

      <Alerts session={s.id} events={s.events} manager={s.manager} />
      <Photos session={s.id} count={s.photos} needReason={s.status !== "in_progress"} views={s.views.map((v) => ({ ...v, at: at(v.at) }))} />

      {s.cases.length > 0 && (
        <section className="card space-y-2 text-sm">
          <h2 className="font-semibold">{t("ew.incidents")}</h2>
          <ul>{s.cases.map((c) => <li key={c.id}>{s.manager ? <Link className="text-[var(--brand)] underline" href={`/quan-tri/liem-chinh/${c.id}`}>{t(`ew.inc.${c.type}` as "ew.inc.OTHER")}</Link> : t(`ew.inc.${c.type}` as "ew.inc.OTHER")} · {t(`ew.incSt.${c.status}` as "ew.incSt.open")} · {at(c.at)}</li>)}</ul>
        </section>
      )}

      {s.files.length > 0 && (
        <section className="card space-y-3 text-sm">
          <h2 className="font-semibold">{t("ew.files")}</h2>
          <p className="text-slate-600">{t("ew.filesLead")}</p>
          {s.files.map((f) => (
            <div key={f.path} className="space-y-1 border-t border-slate-100 pt-2">
              <p><b>{f.name}</b> · {f.reasons.map((x) => t(`ew.fr.${x}` as "ew.fr.MACRO")).join(", ")} · {at(f.at)}</p>
              {f.released ? <p className="text-emerald-700">{t("ew.fileReleased")}</p> : f.verdict === "SUSPECT" && s.manager && <ReleaseFile path={f.path} />}
            </div>
          ))}
        </section>
      )}

      {diary.length > 0 && (
        <section className="card space-y-2 text-sm">
          <h2 className="font-semibold">{t("ew.diary")}</h2>
          <ol className="space-y-2">{diary.map((d, i) => <li key={i}><span className="text-xs text-slate-500">{at(d.at)}{d.by ? ` · ${d.by}` : ""}</span><p><b>{d.what}:</b> {d.text}{d.extra && <span className="text-slate-500"> ({d.extra})</span>}</p></li>)}</ol>
        </section>
      )}

      {behavior && behavior.answered > 0 && (
        <section className="card space-y-3 text-sm">
          <div><h2 className="font-semibold">{t("ew.behavior")}</h2><p className="text-slate-600">{t("ew.behaviorLead")}</p></div>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t("ew.bhSpeed", { m: behavior.median_s ?? 0, max: behavior.longest_s ?? 0 })}</li>
            <li>{t("ew.bhFast", { n: behavior.fast, run: behavior.fast_run })}</li>
            <li>{t("ew.bhChange", { n: behavior.revised, r: behavior.to_right, w: behavior.to_wrong })}</li>
          </ul>
          {behavior.similar.length ? (
            <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>{t("ew.simWith")}</th><th>{t("ew.simCommon")}</th><th>{t("ew.simBoth")}</th><th>{t("ew.simSame")}</th></tr></thead>
              <tbody>{behavior.similar.map((x) => <tr key={x.code}><td className="font-mono text-xs">{x.code}</td><td>{x.common}</td><td>{x.both_wrong}</td><td>{x.same_wrong}</td></tr>)}</tbody></table></div>
          ) : <p>{t("ew.simNone")}</p>}
        </section>
      )}
    </div>
  );
}
