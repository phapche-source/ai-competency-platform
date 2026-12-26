"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { dateLocale, type MessageKey } from "@/i18n/config";
import type { ExamSession } from "@/lib/exam/theory";
import { captureJpeg, countFaces, isLookingAway, liveStepDone, loadFaceLandmarker, openMedia, Proctor, type FaceReading, type LiveStep, type ProctorMode } from "@/lib/proctor/engine";
import type { ProctorEventType } from "@/lib/proctor/types";
import type { ProctorResult } from "@/lib/proctor/record";
import { ExamClock } from "@/components/exam-clock";
import { ExamRoom, RoomNotices, RoomRules, RoomTools, useRoom } from "@/components/exam-room";
import { decryptPaper } from "@/lib/exam/paper-crypto";
import { postJson } from "@/lib/exam/outbox";
import type { EncryptedPaper, WatchRule } from "@/lib/exam/room";
import { beginAction } from "../actions";
import { ExamRunner } from "./exam-runner";
import { DeviceTest, type DeviceReport } from "./device-test";
import type { CheckinIdentity } from "@/lib/candidate/profile";

type Stage = "devices" | "checkin" | "resume" | "exam";

async function sendRecord(api: string, sessionId: string, fd: FormData): Promise<ProctorResult> {
  const r = await fetch(`${api}/${sessionId}/giam-sat`, { method: "POST", body: fd, signal: AbortSignal.timeout(30_000) });
  return (await r.json()) as ProctorResult;
}

export function ProctoredExam({ session, serverNow, identity, resume }: { session: ExamSession; serverNow: number; identity: CheckinIdentity; resume: boolean }) {
  const [begun, setBegun] = useState<ExamSession | null>(null);
  const current = begun ?? session;
  // The locked paper is fetched while the candidate tests the camera, so opening it needs only a short answer from the server.
  const paper = useRef<EncryptedPaper | null>(null);
  useEffect(() => {
    if (session.started_at) return;
    const id = setTimeout(() => {
      void fetch(`/api/thi/${session.session_id}/de`, { cache: "no-store", signal: AbortSignal.timeout(90_000) }).then((r) => r.json())
        .then((r: { paper?: EncryptedPaper | null }) => { paper.current = r.paper ?? null; }).catch(() => {});
    }, 1000 + Math.random() * 7000);
    return () => clearTimeout(id);
  }, [session.session_id, session.started_at]);
  const begin = useCallback(async (id: string) => {
    if (paper.current) {
      try {
        const r = await postJson<{ ok?: boolean; key?: string; clock?: { started_at: string; deadline: string } }>(`/api/thi/${id}/de`, {}, 60_000);
        if (r.ok && r.key && r.clock) {
          const items = await decryptPaper<ExamSession["items"]>(paper.current, r.key);
          if (items.length) return { session: { ...session, ...r.clock, status: "in_progress", items } };
        }
      } catch { /* fall through: the usual way asks the server for the paper and shows any reason */ }
    }
    return beginAction(id);
  }, [session]);
  return (
    <Proctored sessionId={session.session_id} mode="theory" identity={identity} serverNow={serverNow} resume={resume}>
      {current.started_at ? <ExamRunner session={current} /> : <StartClock sessionId={session.session_id} begin={begin} onStarted={setBegun} />}
    </Proctored>
  );
}

/** Shown once check-in is done: starts the clock and opens the paper. */
export function StartClock<S>({ sessionId, begin: start, onStarted }: {
  sessionId: string; begin: (id: string) => Promise<{ session?: S; error?: string }>; onStarted: (s: S) => void;
}) {
  const { t } = useT();
  const asked = useRef(false);
  const [err, setErr] = useState<string | null>(null);
  const begin = useCallback(async () => {
    setErr(null);
    const r = await start(sessionId).catch((): { session?: S; error?: string } => ({ error: t("room.startOffline") }));
    if (r.session) onStarted(r.session);
    else setErr(r.error ?? t("room.startOffline"));
  }, [sessionId, start, onStarted, t]);
  useEffect(() => {
    if (asked.current) return; // one request, however often the page redraws
    asked.current = true;
    void begin();
  }, [begin]);
  return (
    <div className="card space-y-3 text-center">
      <p>{err ?? t("room.startingClock")}</p>
      {err && <button type="button" className="btn mx-auto" onClick={() => void begin()}>{t("room.retry")}</button>}
    </div>
  );
}

/** Device test, then check-in, then render children with the proctoring panel running. */
export function Proctored({ sessionId, mode, identity, serverNow, resume = false, api = "/api/thi", snapshotMs, children }: {
  sessionId: string; mode: ProctorMode; identity: CheckinIdentity; serverNow: number;
  /** The candidate checked in on this browser and the clock is running: one click takes them back. */
  resume?: boolean;
  /** Where photos and events are sent, and the time between two photos, when another programme uses this room. */
  api?: string; snapshotMs?: number; children: React.ReactNode;
}) {
  // Decided once: the page data reloads when the clock starts, and by then the candidate has already checked in here.
  const [resumed] = useState(resume);
  const [stage, setStage] = useState<Stage>(resumed ? "resume" : "devices");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<DeviceReport | null>(null);
  const [pendingServer, setPendingServer] = useState(false);
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  // The buttons that lead here sit low on the page; every step starts from its top.
  useEffect(() => { window.scrollTo(0, 0); }, [stage]);

  let body: React.ReactNode;
  if (stage === "resume")
    body = <Resume onDone={(s) => { setStream(s); setStage("exam"); }} fullscreen={mode === "theory"} />;
  else if (stage === "devices")
    body = <div className="space-y-4"><RoomRules /><DeviceTest mode={mode} onDone={(s, report) => { setStream(s); setDevices(report); setStage("checkin"); }} /></div>;
  else if (stage === "checkin" || !stream)
    body = <CheckIn api={api} sessionId={sessionId} mode={mode} identity={identity} stream={stream} setStream={setStream} devices={devices}
      onDone={(pending) => { setPendingServer(pending); setStage("exam"); }} />;
  else
    body = (
      <>
        <ProctorPanel api={api} snapshotMs={snapshotMs} sessionId={sessionId} mode={mode} stream={stream} pendingServer={pendingServer} photoAtStart={resumed} />
        <RoomTools />
        <RoomNotices />
        <Sized>{children}</Sized>
      </>
    );
  // Calls to the proctor, pauses and extra time exist for the V-THRIVE exams only; other programmes keep the plain room.
  return <ExamClock serverNow={serverNow}>{api === "/api/thi" ? <ExamRoom sessionId={sessionId} started={stage === "exam"}>{body}</ExamRoom> : body}</ExamClock>;
}

/** The questions in the size the candidate picked. */
function Sized({ children }: { children: React.ReactNode }) {
  const size = useRoom()?.size ?? 1;
  return <div data-exam-room className="pb-28 lg:pb-0" style={size === 1 ? undefined : { zoom: size }}>{children}</div>;
}

/** After a reload in the middle of an exam: reopen the camera and go straight back to the questions. */
function Resume({ onDone, fullscreen }: { onDone: (s: MediaStream) => void; fullscreen: boolean }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const go = async () => {
    setBusy(true); setErr(false);
    try {
      if (fullscreen) await document.documentElement.requestFullscreen?.().catch(() => {});
      onDone(await openMedia());
    } catch {
      setErr(true);
      setBusy(false);
    }
  };
  return (
    <div className="card mx-auto max-w-lg space-y-4 text-center">
      <h1 className="text-xl font-bold">{t("room.resumeTitle")}</h1>
      <p className="text-slate-600">{t("room.resumeText")}</p>
      {err && <p className="text-sm text-red-600">{t("proctor.cameraDenied")}</p>}
      <button type="button" className="btn mx-auto" disabled={busy} onClick={() => void go()}>{busy ? t("room.resuming") : t("room.resumeButton")}</button>
    </div>
  );
}

function useVideo(stream: MediaStream | null) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && stream && ref.current.srcObject !== stream) {
      ref.current.srcObject = stream;
      void ref.current.play().catch(() => {});
    }
  }, [stream]);
  return ref;
}

function CheckIn({ api, sessionId, mode, identity, stream, setStream, devices, onDone }: {
  api: string; sessionId: string; mode: ProctorMode; identity: CheckinIdentity; stream: MediaStream | null; setStream: (s: MediaStream) => void; devices: DeviceReport | null; onDone: (pendingServer: boolean) => void;
}) {
  const { t } = useT();
  const room = useRoom();
  // Face analysis needs its own consent. Until the server answers nothing is analysed.
  const bio = room ? room.state?.biometric : true;
  const [bioPick, setBioPick] = useState<boolean | null>(null); // the tick shows at once; the analysis waits for the saved answer
  const live = useLiveness();
  const video = useVideo(stream);
  const [agree, setAgree] = useState(false);
  const [isMe, setIsMe] = useState(false);
  const [camErr, setCamErr] = useState(false);
  const [model, setModel] = useState<"loading" | "ready" | "error">("loading");
  const [faces, setFaces] = useState(-1);
  const [away, setAway] = useState(false);
  const [mic, setMic] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tries = useRef(0);

  const enable = async () => {
    setCamErr(false);
    try { setStream(await openMedia()); } catch { setCamErr(true); }
  };

  // Face check twice a second while on this screen.
  useEffect(() => {
    if (!stream || !bio) return;
    let alive = true, raf = 0, last = 0;
    loadFaceLandmarker().then((fl) => {
      if (!alive) return;
      setModel("ready");
      const tick = (ts: number) => {
        raf = requestAnimationFrame(tick);
        const v = video.current;
        if (!v || v.readyState < 2 || ts - last < 400) return;
        last = ts;
        try {
          const r = countFaces(fl, v, ts);
          setFaces(r.faces);
          setAway(r.faces === 1 && r.landmarks ? isLookingAway(r.landmarks, r.shapes) : false);
          if (r.faces === 1 && r.landmarks) live.see((s) => liveStepDone(s, r.landmarks, r.shapes));
        } catch { /* frame not ready */ }
      };
      raf = requestAnimationFrame(tick);
    }).catch(() => alive && setModel("error"));
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [stream, video, bio, live]);

  // Microphone level meter.
  useEffect(() => {
    if (!stream?.getAudioTracks().length) return;
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const id = setInterval(() => {
      an.getByteTimeDomainData(buf);
      let peak = 0;
      for (const b of buf) peak = Math.max(peak, Math.abs(b - 128));
      setMic(Math.min(1, peak / 64));
    }, 150);
    return () => { clearInterval(id); void ctx.close(); };
  }, [stream]);

  const faceOk = faces === 1 && !away;
  const noAnalysis = bio === false || model === "error";
  const canGo = identity.complete && isMe && agree && stream && (noAnalysis || (faceOk && (!room || live.finished))) && !busy;

  const go = async () => {
    if (!video.current) return;
    setBusy(true); setErr(null);
    try {
      if (mode === "theory") await document.documentElement.requestFullscreen?.().catch(() => {});
      const jpeg = await captureJpeg(video.current, 640, 0.85);
      if (!jpeg) throw new Error("camera");
      const fd = new FormData();
      fd.set("sessionId", sessionId); fd.set("kind", "checkin"); fd.set("photo", jpeg, "checkin.jpg");
      fd.set("faces", String(faces)); fd.set("detail", JSON.stringify({ consent: true, identity_confirmed: true, model, biometric: bio !== false, ...(noAnalysis || !live.result ? {} : { liveness: { result: live.result, tries: live.tries, provider: "browser" } }), ua: navigator.userAgent.slice(0, 160), devices }));
      const r = await sendRecord(api, sessionId, fd);
      if (r.ok && r.score != null && r.score < 0.6 && tries.current < 2) {
        tries.current += 1;
        setErr(t("proctor.mismatch", { pct: Math.round(r.score * 100), n: 3 - tries.current }));
      } else if (r.ok) onDone(false);
      else if (r.notReady) onDone(true);
      else setErr(t("room.photoFailed"));
    } catch {
      setErr(t("room.photoFailed"));
    } finally {
      setBusy(false);
    }
  };

  const faceMsg: MessageKey = model === "loading" ? "proctor.loadingModel" : faces === 1 ? (away ? "proctor.faceAway" : "proctor.faceOk") : faces > 1 ? "proctor.faceMany" : "proctor.faceNone";

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_380px]">
      <div className="card space-y-4">
        <h1 className="text-xl font-bold">{t("proctor.checkinTitle")}</h1>
        <p className="text-sm text-slate-600">{t("proctor.checkinLead")}</p>
        <div>
          <p className="text-sm font-semibold">{t("proctor.rules")}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>{t("proctor.rule1")}</li>
            {mode === "theory" ? <><li>{t("proctor.rule2")}</li><li>{t("proctor.rule3")}</li><li>{t("proctor.rule4")}</li></>
              : <><li>{t("proctor.rule3")}</li><li>{t("proctor.rulePractical")}</li></>}
          </ul>
        </div>
        <IdentityCard identity={identity} isMe={isMe} setIsMe={setIsMe} />
        <label className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm">
          <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>{t("proctor.consent")}</span>
        </label>
        {room?.state && (
          <label className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm">
            <input type="checkbox" className="mt-1" checked={bioPick ?? !!bio} disabled={bioPick !== null}
              onChange={(e) => { setBioPick(e.target.checked); void room.post({ do: "biometric", granted: e.target.checked }).finally(() => setBioPick(null)); }} />
            <span>{t("live.bioConsent")}</span>
          </label>
        )}
        <ol className="space-y-2 text-sm">
          <Step ok={identity.complete && isMe} label={t("proctor.step0")} />
          <Step ok={!!devices} label={t("dev.stepDone")} />
          <Step ok={!!stream} label={t("proctor.step1")} />
          {bio !== false && <><Step ok={faceOk} label={t("proctor.step2")} />{room && <Step ok={live.finished} label={t("live.realTitle")} />}</>}
          <Step ok={false} label={t("proctor.step3")} />
          {mode === "theory" && <Step ok={false} label={t("proctor.step4")} />}
        </ol>
      </div>
      <div className="card space-y-3">
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-900">
          <video ref={video} muted playsInline className="h-full w-full -scale-x-100 object-cover" />
          {stream && bio && (
            <span className={`absolute left-2 top-2 rounded px-2 py-1 text-xs font-medium ${faceOk ? "bg-emerald-600 text-white" : "bg-amber-500 text-white"}`}>{t(faceMsg)}</span>
          )}
        </div>
        {stream && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {t("proctor.micLevel")}
            <div className="h-2 flex-1 rounded bg-slate-100"><div className="h-2 rounded bg-emerald-500 transition-all" style={{ width: `${Math.round(mic * 100)}%` }} /></div>
          </div>
        )}
        {room && stream && bio && model === "ready" && <LivenessBox live={live} ready={faceOk} />}
        {!stream && <button type="button" className="btn w-full justify-center" onClick={enable}>{t("proctor.allowCamera")}</button>}
        {camErr && <p className="text-sm text-red-600">{t("proctor.cameraDenied")}</p>}
        {err && <p className="text-sm text-red-600">{err}</p>}
        {stream && (
          <button type="button" className="btn w-full justify-center" disabled={!canGo} onClick={go}>
            {busy ? t("proctor.capturing") : t("proctor.capture")}
          </button>
        )}
      </div>
    </div>
  );
}

const LIVE_SECONDS = 20;
/** Two random movements, each within the time limit. After two failed tries the candidate goes on and staff look at the photo. */
function useLiveness() {
  const [steps, setSteps] = useState<LiveStep[]>([]);
  const [tries, setTries] = useState(0);
  const [result, setResult] = useState<"PASSED" | "NEEDS_REVIEW" | null>(null);
  const cur = useRef<{ steps: LiveStep[]; rest: boolean }>({ steps: [], rest: false });
  const see = useCallback((done: (s: LiveStep) => boolean) => {
    const c = cur.current;
    if (!c.steps.length) return;
    // Eyes open and head straight between two steps, so one long movement cannot count twice.
    if (c.rest) { if (!done("blink") && !done("left") && !done("right")) c.rest = false; return; }
    if (!done(c.steps[0])) return;
    c.steps = c.steps.slice(1); c.rest = true;
    setSteps(c.steps);
    if (!c.steps.length) setResult("PASSED");
  }, []);
  const begin = useCallback(() => {
    const turn: LiveStep = Math.random() < 0.5 ? "left" : "right";
    const s: LiveStep[] = Math.random() < 0.5 ? ["blink", turn] : [turn, "blink"];
    cur.current = { steps: s, rest: true };
    setSteps(s); setTries((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!steps.length) return;
    const id = setTimeout(() => { cur.current = { steps: [], rest: false }; setSteps([]); if (tries >= 2) setResult("NEEDS_REVIEW"); }, LIVE_SECONDS * 1000);
    return () => clearTimeout(id);
  }, [steps, tries]);
  return useMemo(() => ({ step: steps[0] ?? null, tries, result, finished: result !== null, see, begin }), [steps, tries, result, see, begin]);
}

function LivenessBox({ live, ready }: { live: ReturnType<typeof useLiveness>; ready: boolean }) {
  const { t } = useT();
  if (live.result) return <p className={`rounded-lg px-3 py-2 text-sm ${live.result === "PASSED" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>{t(live.result === "PASSED" ? "live.realOk" : "live.realStaff")}</p>;
  if (live.step) return <p className="rounded-lg bg-slate-900 px-3 py-3 text-center text-lg font-semibold text-white" aria-live="assertive">{t(`live.step.${live.step}`)}</p>;
  return (
    <div className="space-y-2 text-sm">
      <p className="text-slate-600">{t(live.tries ? "live.realAgain" : "live.realLead")}</p>
      <button type="button" className="btn-ghost w-full justify-center" disabled={!ready} onClick={live.begin}>{t("live.realStart")}</button>
    </div>
  );
}

function IdentityCard({ identity, isMe, setIsMe }: { identity: CheckinIdentity; isMe: boolean; setIsMe: (v: boolean) => void }) {
  const { t, locale } = useT();
  if (!identity.complete)
    return (
      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
        {t("proctor.idMissing")} <a className="font-semibold underline" href="/ho-so">{t("profile.nav")}</a>
      </p>
    );
  const dob = identity.dob ? new Date(identity.dob).toLocaleDateString(dateLocale(locale), { timeZone: "UTC" }) : "—";
  return (
    <div className="rounded-lg border border-slate-200 p-3 text-sm">
      <p className="mb-2 font-semibold">{t("proctor.idTitle")}</p>
      <div className="flex gap-3">
        {identity.photoUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={identity.photoUrl} alt={t("proctor.idPhoto")} className="h-24 w-20 rounded object-cover" />
          : <div className="flex h-24 w-20 items-center justify-center rounded bg-slate-100 text-xs text-slate-400">{t("proctor.idPhoto")}</div>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-slate-500">{t("proctor.idName")}</dt><dd className="font-medium">{identity.fullName}</dd>
          <dt className="text-slate-500">{t("proctor.idDob")}</dt><dd>{dob}</dd>
          <dt className="text-slate-500">{t("proctor.idCccd")}</dt><dd>•••• {identity.idLast4 ?? "—"}</dd>
        </dl>
      </div>
      <label className="mt-3 flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={isMe} onChange={(e) => setIsMe(e.target.checked)} />
        <span>{t("proctor.idConfirm")}</span>
      </label>
    </div>
  );
}

function Step({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${ok ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-500"}`}>{ok ? "✓" : "•"}</span>
      {label}
    </li>
  );
}

type Toast = { id: number; type: ProctorEventType };

function ProctorPanel({ api, snapshotMs, sessionId, mode, stream, pendingServer, photoAtStart }: { api: string; snapshotMs?: number; sessionId: string; mode: ProctorMode; stream: MediaStream; pendingServer: boolean; photoAtStart: boolean }) {
  const { t } = useT();
  const room = useRoom();
  const live = useRef(room);
  useEffect(() => { live.current = room; }, [room]);
  const rule = room?.state ? JSON.stringify(room.state.watch) : "{}";
  const bio = room ? room.state?.biometric === true : true; // nothing about the face is analysed before the consent is known
  const video = useVideo(stream);
  const [count, setCount] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reading, setReading] = useState<FaceReading | null>(null);
  const [fsLost, setFsLost] = useState(false);
  const outbox = useRef<{ fd: FormData; tries: number }[]>([]);
  const sending = useRef(false);

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (outbox.current.length) {
        const job = outbox.current[0];
        const r = await sendRecord(api, sessionId, job.fd).catch(() => null);
        if (!r) return; // no connection: keep everything and try again later
        // A record the server keeps refusing must not hold back the ones after it.
        if (!r.ok && !r.notReady && r.error !== "BAD_INPUT" && ++job.tries < 5) return;
        outbox.current.shift();
      }
    } finally {
      sending.current = false;
    }
  }, [api, sessionId]);

  const enqueue = useCallback((fd: FormData) => {
    outbox.current.push({ fd, tries: 0 });
    // Long outage: photos take memory, so the oldest periodic one goes first; events are always kept.
    if (outbox.current.length > 60) {
      const i = outbox.current.findIndex((j, n) => n > 0 && !j.fd.has("type"));
      if (i > 0) outbox.current.splice(i, 1);
    }
    void flush();
  }, [flush]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let id = 0;
    const p = new Proctor(v, stream, {
      onEvent: (e, photo) => {
        const fd = new FormData();
        fd.set("sessionId", sessionId); fd.set("type", e.type); fd.set("detail", JSON.stringify({ ...e.detail, at: new Date(e.at).toISOString() }));
        if (photo) fd.set("photo", photo, "event.jpg");
        enqueue(fd);
        if (e.type !== "SNAPSHOT_FAILED" && e.detail?.severity !== "info") {
          setCount((c) => c + 1);
          const toast = { id: ++id, type: e.type };
          setToasts((x) => [...x.slice(-2), toast]);
          setTimeout(() => setToasts((x) => x.filter((y) => y.id !== toast.id)), 6000);
        }
      },
      onSnapshot: (kind, jpeg) => {
        const fd = new FormData();
        fd.set("sessionId", sessionId); fd.set("kind", kind); fd.set("photo", jpeg, "snap.jpg");
        enqueue(fd);
      },
      onReading: setReading,
      onFullscreenLost: () => { if (mode === "theory") setFsLost(true); },
    }, mode, { snapshotMs, rule: JSON.parse(rule) as WatchRule, biometric: bio, light: () => !!live.current?.light, aloud: () => !!live.current?.state?.support.read_aloud });
    void p.start();
    // Back after a reload: one photo now, so the identity check has no gap.
    const first = photoAtStart ? setTimeout(async () => {
      const jpeg = await captureJpeg(v, 640, 0.85).catch(() => null);
      if (!jpeg) return;
      const fd = new FormData();
      fd.set("kind", "checkin"); fd.set("photo", jpeg, "resume.jpg"); fd.set("detail", JSON.stringify({ resumed: true, at: new Date().toISOString() }));
      enqueue(fd);
    }, 1500) : undefined;
    const retry = setInterval(() => void flush(), 10_000);
    return () => { p.stop(); clearInterval(retry); clearTimeout(first); };
  }, [sessionId, stream, video, flush, enqueue, mode, photoAtStart, snapshotMs, rule, bio]);

  const ok = reading ? reading.faces === 1 && !reading.lookingAway : true;
  return (
    <>
      {/* Practical exam on a phone: a strip along the bottom edge, so the camera never covers the text. */}
      <div className={`fixed z-30 overflow-hidden border-slate-200 bg-white shadow-lg sm:bottom-3 sm:left-auto sm:right-3 sm:block sm:w-44 sm:rounded-xl sm:border ${mode === "practical" ? "inset-x-0 bottom-0 flex items-center border-t" : "bottom-3 right-3 w-28 rounded-xl border"}`}>
        <video ref={video} muted playsInline className={`aspect-[4/3] -scale-x-100 bg-slate-900 object-cover sm:w-full ${mode === "practical" ? "w-14" : "w-full"}`} />
        <div className="flex flex-1 items-center justify-between px-2 py-1 text-[11px]">
          <span className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-500"}`} />{t("proctor.monitoring")}</span>
          {count > 0 && <span className="text-red-600">{t("proctor.warnings", { n: count })}</span>}
        </div>
        {pendingServer && <p className="px-2 pb-1 text-[10px] text-amber-700">{t("proctor.serverPending")}</p>}
      </div>
      <div className="fixed left-1/2 top-3 z-40 w-full max-w-md -translate-x-1/2 space-y-2 px-3" aria-live="assertive">
        {toasts.map((x) => (
          <p key={x.id} className="rounded-lg bg-red-600 px-4 py-2 text-sm text-white shadow">⚠ {t(`proctor.events.${x.type}` as MessageKey)}</p>
        ))}
      </div>
      {fsLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/90 p-4" role="alertdialog" aria-modal="true">
          <div className="card max-w-md space-y-3 text-center">
            <h2 className="text-lg font-semibold">{t("proctor.fullscreenLost")}</h2>
            <p className="text-sm text-slate-600">{t("proctor.fullscreenLostText")}</p>
            <button type="button" className="btn mx-auto" onClick={() => document.documentElement.requestFullscreen?.().then(() => setFsLost(false)).catch(() => setFsLost(false))}>
              {t("proctor.backToFullscreen")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
