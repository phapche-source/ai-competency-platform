"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { liveAction } from "../actions";
import { HoldRequests, SessionTools } from "../forms";
import { LEVEL, supportText, type LiveData, type Places, type WatchRow } from "../shared";

const EVERY = 8000;
/** The candidate's browser reports every few seconds; after this long the connection is treated as lost. */
const QUIET = 45_000;

export function LiveBoard({ places, first }: { places: Places; first: LiveData }) {
  const { t } = useT();
  const [place, setPlace] = useState("");
  const [data, setData] = useState(first);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "attention">("all");
  const latest = useRef(0);
  const load = useCallback(async () => {
    const mine = ++latest.current;
    const r = await liveAction(place).catch(() => ({ error: t("ew.liveOffline") }));
    if (mine !== latest.current) return; // a newer answer is on its way
    if ("error" in r) setErr(r.error); else { setErr(null); setData(r); }
  }, [place, t]);
  useEffect(() => {
    const now = setTimeout(() => void load(), 0);
    const id = setInterval(() => { if (!document.hidden) void load(); }, EVERY);
    return () => { clearTimeout(now); clearInterval(id); };
  }, [load]);
  const now = new Date(data.now).getTime();
  const lost = (s: WatchRow) => !s.last_seen || now - new Date(s.last_seen).getTime() > QUIET;
  const attention = (s: WatchRow) => !!s.help || !!s.holds?.length || !!s.paused_at || s.signal.open > 0 || lost(s);
  const rows = filter === "all" ? data.rows : data.rows.filter(attention);
  const left = (s: WatchRow) => (s.deadline ? Math.max(0, Math.round((new Date(s.deadline).getTime() - (s.paused_at ? new Date(s.paused_at).getTime() : now)) / 60_000)) : null);
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-3 text-sm">
        <label className="grow sm:max-w-sm">{t("ew.place")}
          <select className="input mt-1" value={place} onChange={(e) => setPlace(e.target.value)}>
            <option value="">{t(places.manager ? "ew.placeAll" : "ew.placeMine")}</option>
            {places.slots.length > 0 && <optgroup label={t("ew.placeSlots")}>{places.slots.map((s) => <option key={s.id} value={`slot:${s.id}`}>{s.label}</option>)}</optgroup>}
            {places.rounds.length > 0 && <optgroup label={t("ew.placeRounds")}>{places.rounds.map((s) => <option key={s.id} value={`round:${s.id}`}>{s.label}</option>)}</optgroup>}
          </select>
        </label>
        <label className="flex items-center gap-2 py-2"><input type="checkbox" checked={filter === "attention"} onChange={(e) => setFilter(e.target.checked ? "attention" : "all")} />{t("ew.needLook", { n: data.rows.filter(attention).length })}</label>
        <p className="ml-auto py-2 text-slate-600" role="status">{err ?? t("ew.liveCount", { n: data.total })}</p>
      </div>
      {!rows.length && <p className="card text-slate-600">{t("ew.liveNone")}</p>}
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((s) => {
          const support = supportText(t, s.support);
          return (
            <li key={s.id} className={`card space-y-2 text-sm ${s.help ? "!border-amber-500" : s.signal.level === "HIGH" ? "!border-red-400" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link href={`/quan-tri/giam-sat/${s.id}`} className="font-semibold text-[var(--brand)] underline">{s.name ?? s.code}</Link>
                  <p className="text-xs text-slate-600">{s.seat ? `${t("eo.seat")} ${s.seat}${s.room ? `, ${s.room}` : ""} · ` : ""}{s.population}{s.level ? ` ${s.level}` : ""} · {t(`eo.kind.${s.part}`)}</p>
                </div>
                <span className={`shrink-0 rounded px-2 py-0.5 text-xs ${LEVEL[s.signal.level]}`}>{t(`ew.level.${s.signal.level}`)}</span>
              </div>
              <p className="tabular-nums">{t("ew.progress", { a: s.answered, b: s.total })}{left(s) != null && ` · ${t("ew.minLeft", { n: left(s)! })}`}</p>
              {s.help && <p className="rounded-lg bg-amber-100 px-3 py-2 font-medium text-amber-950">{t("ew.helpText", { text: s.help.body && s.help.body !== "..." ? s.help.body : t("ew.helpNoText") })}</p>}
              {s.paused_at && <p className="font-medium text-amber-800">{t("ew.isPaused")}</p>}
              {lost(s) && !s.paused_at && <p className="text-red-700">{t("ew.lost")}</p>}
              {s.signal.open > 0 && <p className="text-xs text-slate-600">{t("ew.unhandled", { n: s.signal.open })}</p>}
              {support && <p className="text-xs text-amber-800">{t("eo.support", { note: support })}</p>}
              <HoldRequests holds={s.holds ?? []} manager={places.manager} onDone={load} />
              <SessionTools s={s} manager={places.manager} onDone={load} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
