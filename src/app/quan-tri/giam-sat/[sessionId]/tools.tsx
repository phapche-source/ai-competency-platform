"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { dateLocale } from "@/i18n/config";
import { ActionForm } from "../../action-form";
import { handleAlertsAction, openIncidentAction, openPhotosAction, releaseFileAction } from "../actions";
import { eventName, INCIDENTS, SEV, type Photos as PhotoData, type WatchEvent } from "../shared";

const useClock = () => {
  const { locale } = useT();
  return (d: string) => new Date(d).toLocaleTimeString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" });
};

/** Alerts of one exam: choose some, then record what was done or open an incident with them as evidence. */
export function Alerts({ session, events, manager }: { session: string; events: WatchEvent[]; manager: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const time = useClock();
  const [picked, setPicked] = useState<string[]>([]);
  const [info, setInfo] = useState(false);
  const real = events.filter((e) => e.severity !== "info");
  const shown = info ? events : real;
  const done = () => { setPicked([]); router.refresh(); };
  const ids = picked.map((x) => <input key={x} type="hidden" name="event" value={x} />);
  const open = real.filter((e) => !e.result).map((e) => e.id);
  return (
    <section className="card space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("ew.alertsTitle", { n: real.length })}</h2>
        <div className="flex flex-wrap gap-3">
          {open.length > 0 && <button type="button" className="text-xs underline" onClick={() => setPicked(picked.length ? [] : open)}>{t(picked.length ? "ew.pickNone" : "ew.pickOpen")}</button>}
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={info} onChange={(e) => setInfo(e.target.checked)} />{t("ew.showInfo")}</label>
        </div>
      </div>
      {!shown.length && <p className="text-slate-600">{t("ew.alertsNone")}</p>}
      <ol className="max-h-[32rem] space-y-1 overflow-y-auto">
        {shown.map((e) => (
          <li key={e.id}>
            <label className="flex flex-wrap items-center gap-2 rounded px-1 py-1 hover:bg-slate-50">
              {e.severity !== "info" && <input type="checkbox" checked={picked.includes(e.id)} onChange={(x) => setPicked(x.target.checked ? [...picked, e.id] : picked.filter((i) => i !== e.id))} />}
              <span className="font-mono text-xs text-slate-500">{time(e.at)}</span>
              <span className={`rounded px-2 py-0.5 text-xs ${SEV[e.severity] ?? SEV.info}`}>{t(`ew.sev.${e.severity}`)}</span>
              <span>{eventName(t, e.type)}{typeof e.detail?.object === "string" && ` (${e.detail.object})`}</span>
              {e.result && <span className="text-xs text-emerald-800">{t(`ew.res.${e.result}` as "ew.res.NOTED")}{e.by ? `, ${e.by}` : ""}{e.note ? `: ${e.note}` : ""}</span>}
            </label>
          </li>
        ))}
      </ol>
      {picked.length > 0 && (
        <div className="grid gap-5 border-t border-slate-100 pt-3 md:grid-cols-2">
          <ActionForm action={handleAlertsAction} submit={t("ew.resSave", { n: picked.length })} onDone={done}>
            {ids}
            <label className="block">{t("ew.resTitle")}<select name="result" className="input mt-1">{(["NOTED", "REMINDED", "ESCALATED", "FALSE_ALARM"] as const).map((r) => <option key={r} value={r}>{t(`ew.res.${r}`)}</option>)}</select></label>
            <label className="block">{t("desk.reason")}<input name="note" className="input mt-1" /><small className="text-slate-500">{t("ew.resHint")}</small></label>
          </ActionForm>
        </div>
      )}
      <details className="border-t border-slate-100 pt-3">
        <summary className="cursor-pointer font-medium">{t("ew.incOpen")}</summary>
        <ActionForm action={openIncidentAction} submit={t("ew.incSend")} onDone={done} className="mt-3 space-y-3">
          {ids}<input type="hidden" name="session" value={session} />
          <p className="text-slate-600">{t("ew.incLead", { n: picked.length })}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>{t("ew.incType")}<select name="type" className="input mt-1">{INCIDENTS.map((x) => <option key={x} value={x}>{t(`ew.inc.${x}`)}</option>)}</select></label>
            <label>{t("ew.incSeverity")}<select name="severity" defaultValue="medium" className="input mt-1">{(["low", "medium", "high"] as const).map((x) => <option key={x} value={x}>{t(`ew.incSev.${x}`)}</option>)}</select></label>
          </div>
          <label className="block">{t("ew.incWhat")}<textarea name="note" required minLength={10} maxLength={2000} rows={3} className="input mt-1" /></label>
          {manager && <label className="flex items-start gap-2"><input type="checkbox" name="case" value="1" className="mt-1" /><span>{t("ew.incCase")}</span></label>}
        </ActionForm>
      </details>
    </section>
  );
}

/** Photos stay closed until the viewer says why; the database writes the view log first. */
export function Photos({ session, count, needReason, views }: { session: string; count: number; needReason: boolean; views: { by: string | null; reason: string | null; at: string; photos: number }[] }) {
  const { t } = useT();
  const time = useClock();
  const [why, setWhy] = useState("");
  const [data, setData] = useState<{ reference: string | null; photos: PhotoData["photos"] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="card space-y-3 text-sm">
      <h2 className="font-semibold">{t("ew.photos", { n: count })}</h2>
      {!data && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => {
          const r = await openPhotosAction(session, why).catch(() => ({ error: t("common.error") }));
          if ("error" in r) setErr(r.error); else { setErr(null); setData(r); }
        }); }}>
          <p className="text-slate-600">{t("ew.photosLead")}</p>
          <label className="block">{t(needReason ? "ew.photosWhy" : "ew.photosWhyOpt")}<input className="input mt-1" value={why} onChange={(e) => setWhy(e.target.value)} required={needReason} minLength={needReason ? 5 : undefined} maxLength={300} /></label>
          {err && <p className="text-red-700" role="alert">{err}</p>}
          <button className="btn" disabled={pending || !count}>{pending ? t("desk.working") : t("ew.photosOpen")}</button>
        </form>
      )}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {data.reference && <figure className="overflow-hidden rounded-lg border border-slate-200"><img src={data.reference} alt={t("admin.pdReference")} className="aspect-[4/3] w-full object-cover" /><figcaption className="px-2 py-1 text-xs">{t("admin.pdReference")}</figcaption></figure>}
          {data.photos.map((p) => (
            <figure key={p.id} className={`overflow-hidden rounded-lg border ${p.flagged ? "border-red-500" : "border-slate-200"}`}>
              {p.url ? <img src={p.url} alt={t("ew.photoAt", { at: time(p.at) })} loading="lazy" className="aspect-[4/3] w-full object-cover" /> : <div className="aspect-[4/3] bg-slate-100" />}
              <figcaption className="px-2 py-1 text-xs text-slate-600">{time(p.at)}{p.kind === "checkin" ? ` · ${t("admin.pdCheckin")}` : ""}{p.faces != null ? ` · ${t("admin.pdFaces", { n: p.faces })}` : ""}{p.match != null ? ` · ${t("ew.match", { n: Math.round(Number(p.match) * 100) })}` : ""}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {views.length > 0 && <details><summary className="cursor-pointer text-slate-600">{t("ew.views", { n: views.length })}</summary><ul className="mt-2 space-y-1 text-xs">{views.map((v, i) => <li key={i}>{v.at} · {v.by} · {v.reason ?? t("ew.viewLive")}</li>)}</ul></details>}
    </section>
  );
}

export function ReleaseFile({ path }: { path: string }) {
  const { t } = useT();
  const router = useRouter();
  return (
    <ActionForm action={releaseFileAction} submit={t("ew.fileRelease")} ghost onDone={() => router.refresh()} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="path" value={path} />
      <label className="grow">{t("ew.fileWhy")}<input name="note" required minLength={5} className="input mt-1" /></label>
    </ActionForm>
  );
}
