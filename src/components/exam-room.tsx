"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { postJson } from "@/lib/exam/outbox";
import { packWork } from "@/lib/exam/paper-crypto";
import type { OfflineWork, RoomState } from "@/lib/exam/room";
import { useExamClock } from "./exam-clock";

type Room = {
  state: RoomState | null;
  /** Asks the server now; null when there is no connection. */
  refresh: () => Promise<RoomState | null>;
  post: (body: { do: string; text?: string; granted?: boolean }) => Promise<{ ok?: boolean; error?: string }>;
  light: boolean; setLight: (v: boolean) => void;
  size: number; setSize: (v: number) => void;
  /** The runner registers how to list its answers, for the offline file. */
  setWork: (fn: () => OfflineWork) => void;
  savePack: () => Promise<boolean>;
};
const Ctx = createContext<Room | null>(null);
export const useRoom = () => useContext(Ctx);

const SIZES = [1, 1.15, 1.3, 1.5, 1.75];
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };

/** Keeps the room state fresh for everything inside: clock, pause, messages, granted support. */
export function ExamRoom({ sessionId, started, children }: { sessionId: string; started: boolean; children: React.ReactNode }) {
  const clock = useExamClock();
  const [state, setState] = useState<RoomState | null>(null);
  const [light, setLightState] = useState(false);
  const [size, setSizeState] = useState(1);
  const work = useRef<(() => OfflineWork) | null>(null);
  const key = useRef<string | null>(null);
  const chosen = useRef(false);

  useEffect(() => {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const id = setTimeout(() => {
      const kept = read("aivac-light");
      setLightState(kept ? kept === "1" : !!net && (!!net.saveData || /2g|3g/.test(net.effectiveType ?? "")));
      const s = Number(read("aivac-size"));
      if (SIZES.includes(s)) { chosen.current = true; setSizeState(s); }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const refresh = useCallback(async () => {
    const t0 = performance.now();
    const r = await fetch(`/api/thi/${sessionId}/phong`, { cache: "no-store", signal: AbortSignal.timeout(12_000) }).then((x) => x.json()).catch(() => null) as { now?: number; room?: RoomState } | null;
    if (!r?.room) return null;
    if (r.now) clock.sync(r.now + (performance.now() - t0) / 2);
    setState(r.room);
    if (r.room.support.large_text && !chosen.current) { chosen.current = true; setSizeState(1.3); }
    return r.room;
  }, [sessionId, clock]);

  const paused = !!state?.paused_at;
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    let alive = true;
    const loop = async () => {
      await refresh();
      // A little apart from each other, so a full room does not ask in the same second.
      if (alive) id = setTimeout(loop, (paused ? 7_000 : light ? 45_000 : 20_000) * (0.85 + Math.random() * 0.3));
    };
    id = setTimeout(loop, 300);
    return () => { alive = false; clearTimeout(id); };
  }, [refresh, paused, light]);

  // The key is fetched while there is still a network; it is only useful for this exam.
  useEffect(() => {
    if (!started || key.current) return;
    const id = setTimeout(() => void postJson<{ key?: string }>(`/api/thi/${sessionId}/phong`, { do: "key" }).then((r) => { key.current = r.key ?? null; }).catch(() => {}), 3_000);
    return () => clearTimeout(id);
  }, [started, sessionId, state]);

  const post = useCallback(async (body: { do: string; text?: string; granted?: boolean }) => {
    const r = await postJson<{ ok?: boolean; error?: string }>(`/api/thi/${sessionId}/phong`, body).catch(() => ({ ok: false }) as { ok?: boolean; error?: string });
    if (r.ok) await refresh();
    return r;
  }, [sessionId, refresh]);

  const savePack = useCallback(async () => {
    if (!key.current || !work.current) return false;
    const file = await packWork(sessionId, key.current, work.current());
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([file], { type: "application/json" }));
    a.download = `aivac-${sessionId.slice(0, 8)}-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return true;
  }, [sessionId]);

  const setWork = useCallback((fn: () => OfflineWork) => { work.current = fn; }, []);
  const setLight = useCallback((v: boolean) => { setLightState(v); write("aivac-light", v ? "1" : "0"); }, []);
  const setSize = useCallback((v: number) => { chosen.current = true; setSizeState(v); write("aivac-size", String(v)); }, []);
  const value = useMemo(() => ({ state, refresh, post, light, setLight, size, setSize, setWork, savePack }), [state, refresh, post, light, setLight, size, setSize, setWork, savePack]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** What the venue allows and asks for. Shown before the clock starts and again in the room. */
export function RoomRules() {
  const { t } = useT();
  const s = useRoom()?.state;
  if (!s) return null;
  const { instructions, resources, ai_tools } = s.rules;
  const given = [s.support.extra_percent && t("live.supExtra", { n: s.support.extra_percent }), s.support.large_text && t("live.supText"), s.support.read_aloud && t("live.supAloud"), s.support.captions && t("live.supCaptions")].filter(Boolean);
  if (!instructions && !resources && !ai_tools && !given.length) return null;
  return (
    <section className="card mx-auto max-w-5xl space-y-2 text-sm">
      <h2 className="font-semibold">{t("live.rules")}</h2>
      {instructions && <p className="whitespace-pre-line">{instructions}</p>}
      {resources && <p className="whitespace-pre-line"><b>{t("live.resources")}:</b> {resources}</p>}
      {ai_tools && <p><b>{t("live.aiTools")}:</b> {ai_tools.length ? ai_tools.join(", ") : t("live.aiNone")}</p>}
      {given.length > 0 && <p><b>{t("live.support")}:</b> {given.join(", ")}</p>}
    </section>
  );
}

/** Row of tools above the questions: call a proctor, text size, low-bandwidth mode, the venue's rules. */
export function RoomTools() {
  const { t } = useT();
  const room = useRoom();
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState<"" | "help" | "rules">("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (!room) return null;
  const i = SIZES.indexOf(room.size);
  const hasRules = !!room.state && (!!room.state.rules.instructions || !!room.state.rules.resources || !!room.state.rules.ai_tools || Object.keys(room.state.support).length > 0);
  const call = async () => {
    setBusy(true);
    const r = await room.post({ do: "help", text });
    setBusy(false);
    setNote(r.ok ? t("live.helpSent") : r.error ?? t("live.helpOffline"));
    if (r.ok) { setText(""); setOpen(""); }
  };
  const tool = "rounded-lg border border-slate-300 bg-white px-3 py-1.5 hover:border-slate-500 disabled:opacity-40";
  return (
    <div className="mb-3 space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={tool} aria-expanded={open === "help"} onClick={() => { setNote(null); setOpen(open === "help" ? "" : "help"); }}>{t("live.help")}</button>
        {hasRules && <button type="button" className={tool} aria-expanded={open === "rules"} onClick={() => setOpen(open === "rules" ? "" : "rules")}>{t("live.rules")}</button>}
        <span className="inline-flex items-center gap-1" role="group" aria-label={t("live.textSize")}>
          <button type="button" className={tool} disabled={i <= 0} aria-label={t("live.smaller")} onClick={() => room.setSize(SIZES[i - 1])}>A−</button>
          <button type="button" className={tool} disabled={i >= SIZES.length - 1} aria-label={t("live.larger")} onClick={() => room.setSize(SIZES[i + 1])}>A+</button>
        </span>
        <label className="ml-auto flex items-center gap-2 text-slate-600"><input type="checkbox" checked={room.light} onChange={(e) => room.setLight(e.target.checked)} />{t("live.light")}</label>
      </div>
      {open === "help" && (
        <div className="card flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1">{t("live.helpWhat")}<input className="input mt-1" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <button type="button" className="btn" disabled={busy} onClick={() => void call()}>{t("live.helpSend")}</button>
        </div>
      )}
      {open === "rules" && <RoomRules />}
      {note && <p role="status" className="rounded-lg bg-slate-100 px-3 py-2">{note}</p>}
    </div>
  );
}

/** Pause screen and messages from the proctor; both sit above the questions. */
export function RoomNotices() {
  const { t } = useT();
  const room = useRoom();
  const unread = room?.state?.messages.filter((m) => m.kind !== "HELP" && !m.seen) ?? [];
  const last = unread[unread.length - 1];
  if (room?.state?.paused_at)
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/95 p-4" role="alertdialog" aria-modal="true" aria-labelledby="paused-title">
        <div className="card max-w-md space-y-2 text-center">
          <h2 id="paused-title" className="text-lg font-semibold">{t("live.pausedTitle")}</h2>
          <p className="text-slate-600">{t("live.pausedText")}</p>
          {unread.map((m) => <p key={m.id} className="rounded-lg bg-slate-100 px-3 py-2 text-left text-sm">{m.body}</p>)}
        </div>
      </div>
    );
  if (!room || !last) return null;
  const warn = unread.some((m) => m.kind === "WARNING");
  const box = (
    <div className={`card w-full max-w-md space-y-3 border-2 ${warn ? "border-red-600" : "border-[var(--brand)]"} shadow-xl`}>
      <h2 className="font-semibold">{t(warn ? "live.warnTitle" : "live.msgTitle")}</h2>
      {unread.map((m) => <p key={m.id} className="whitespace-pre-line">{m.body === "AUTO_REMINDER" ? t("live.autoReminder") : m.body}</p>)}
      <button type="button" className="btn" onClick={() => void room.post({ do: "seen" })}>{t("live.read")}</button>
    </div>
  );
  return warn
    ? <div className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-900/60 p-4" role="alertdialog" aria-modal="true">{box}</div>
    : <div className="fixed inset-x-0 bottom-4 z-[55] flex justify-center px-4" role="alert">{box}</div>;
}

/** Shown while the network is down: the candidate can hand the locked file to the venue staff. */
export function OfflinePack({ show }: { show: boolean }) {
  const { t } = useT();
  const room = useRoom();
  const [done, setDone] = useState<boolean | null>(null);
  if (!show || !room) return null;
  return (
    <div className="space-y-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm">
      <p>{t("live.packText")}</p>
      <button type="button" className="btn-ghost" onClick={() => void room.savePack().then(setDone).catch(() => setDone(false))}>{t("live.packSave")}</button>
      {done !== null && <p role="status">{t(done ? "live.packDone" : "live.packFail")}</p>}
    </div>
  );
}

/** Reads one question aloud with the computer's own voice. Only for candidates whose support request was approved. */
export function ReadAloud({ text, lang }: { text: string; lang: string }) {
  const { t } = useT();
  const room = useRoom();
  const [state, setState] = useState<"" | "on" | "none">("");
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.getVoices(); // the browser loads its list of voices only after the first request
    return () => window.speechSynthesis.cancel();
  }, [text]);
  if (!room?.state?.support.read_aloud) return null;
  const play = () => {
    if (!("speechSynthesis" in window)) { setState("none"); return; }
    const synth = window.speechSynthesis;
    synth.cancel();
    if (state === "on") { setState(""); return; }
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    if (!voice) { setState("none"); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = 0.95;
    u.onend = () => setState(""); u.onerror = () => setState("");
    setState("on");
    synth.speak(u);
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      <button type="button" className="rounded-lg border border-slate-300 px-3 py-1 hover:border-slate-500" aria-pressed={state === "on"} onClick={play}>{t(state === "on" ? "live.stopReading" : "live.readAloud")}</button>
      {state === "none" && <span className="text-amber-800">{t("live.noVoice")}</span>}
    </span>
  );
}
