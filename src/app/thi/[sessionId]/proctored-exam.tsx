"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { dateLocale, type MessageKey } from "@/i18n/config";
import type { ExamSession } from "@/lib/exam/theory";
import { captureJpeg, countFaces, isLookingAway, loadFaceLandmarker, openMedia, Proctor, type FaceReading, type ProctorMode } from "@/lib/proctor/engine";
import type { ProctorEventType } from "@/lib/proctor/types";
import { proctorEventAction, proctorSnapshotAction } from "../proctor-actions";
import { beginAction } from "../actions";
import { ExamRunner } from "./exam-runner";
import { DeviceTest, type DeviceReport } from "./device-test";
import type { CheckinIdentity } from "@/lib/candidate/profile";

type Stage = "devices" | "checkin" | "exam";

export function ProctoredExam({ session, serverNow, identity }: { session: ExamSession; serverNow: number; identity: CheckinIdentity }) {
  return (
    <Proctored sessionId={session.session_id} mode="theory" identity={identity}>
      {session.started_at ? <ExamRunner session={session} serverNow={serverNow} /> : <StartClock sessionId={session.session_id} />}
    </Proctored>
  );
}

/** Shown once check-in is done: starts the clock, then reloads the page data so the questions arrive. */
function StartClock({ sessionId }: { sessionId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const begin = useCallback(async () => {
    setErr(null);
    const r = await beginAction(sessionId).catch((e) => ({ error: String(e) }));
    if ("error" in r && r.error) setErr(r.error);
    else router.refresh();
  }, [sessionId, router]);
  useEffect(() => { void begin(); }, [begin]);
  return (
    <div className="card space-y-3 text-center">
      <p>{err ?? t("ops.startingClock")}</p>
      {err && <button type="button" className="btn mx-auto" onClick={() => void begin()}>{t("ops.retry")}</button>}
    </div>
  );
}

/** Device test, then check-in, then render children with the proctoring panel running. */
export function Proctored({ sessionId, mode, identity, children }: { sessionId: string; mode: ProctorMode; identity: CheckinIdentity; children: React.ReactNode }) {
  const [stage, setStage] = useState<Stage>("devices");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<DeviceReport | null>(null);
  const [pendingServer, setPendingServer] = useState(false);
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  if (stage === "devices")
    return <DeviceTest mode={mode} onDone={(s, report) => { setStream(s); setDevices(report); setStage("checkin"); }} />;
  if (stage === "checkin" || !stream)
    return <CheckIn sessionId={sessionId} mode={mode} identity={identity} stream={stream} setStream={setStream} devices={devices}
      onDone={(pending) => { setPendingServer(pending); setStage("exam"); }} />;
  return (
    <>
      <ProctorPanel sessionId={sessionId} mode={mode} stream={stream} pendingServer={pendingServer} />
      {children}
    </>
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

function CheckIn({ sessionId, mode, identity, stream, setStream, devices, onDone }: {
  sessionId: string; mode: ProctorMode; identity: CheckinIdentity; stream: MediaStream | null; setStream: (s: MediaStream) => void; devices: DeviceReport | null; onDone: (pendingServer: boolean) => void;
}) {
  const { t } = useT();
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
    if (!stream) return;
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
        } catch { /* frame not ready */ }
      };
      raf = requestAnimationFrame(tick);
    }).catch(() => alive && setModel("error"));
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [stream, video]);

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
  const canGo = identity.complete && isMe && agree && stream && (faceOk || model === "error") && !busy;

  const go = async () => {
    if (!video.current) return;
    setBusy(true); setErr(null);
    try {
      if (mode === "theory") await document.documentElement.requestFullscreen?.().catch(() => {});
      const jpeg = await captureJpeg(video.current, 640, 0.85);
      if (!jpeg) throw new Error("camera");
      const fd = new FormData();
      fd.set("sessionId", sessionId); fd.set("kind", "checkin"); fd.set("photo", jpeg, "checkin.jpg");
      fd.set("faces", String(faces)); fd.set("detail", JSON.stringify({ consent: true, identity_confirmed: true, model, ua: navigator.userAgent.slice(0, 160), devices }));
      const r = await proctorSnapshotAction(fd);
      if (r.ok && r.score != null && r.score < 0.6 && tries.current < 2) {
        tries.current += 1;
        setErr(t("proctor.mismatch", { pct: Math.round(r.score * 100), n: 3 - tries.current }));
      } else if (r.ok) onDone(false);
      else if (r.notReady) onDone(true);
      else setErr(t("proctor.uploadError", { msg: r.error }));
    } catch (e) {
      setErr(t("proctor.uploadError", { msg: String(e) }));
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
        <ol className="space-y-2 text-sm">
          <Step ok={identity.complete && isMe} label={t("proctor.step0")} />
          <Step ok={!!devices} label={t("dev.stepDone")} />
          <Step ok={!!stream} label={t("proctor.step1")} />
          <Step ok={faceOk} label={t("proctor.step2")} />
          <Step ok={false} label={t("proctor.step3")} />
          {mode === "theory" && <Step ok={false} label={t("proctor.step4")} />}
        </ol>
      </div>
      <div className="card space-y-3">
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-900">
          <video ref={video} muted playsInline className="h-full w-full -scale-x-100 object-cover" />
          {stream && (
            <span className={`absolute left-2 top-2 rounded px-2 py-1 text-xs font-medium ${faceOk ? "bg-emerald-600 text-white" : "bg-amber-500 text-white"}`}>{t(faceMsg)}</span>
          )}
        </div>
        {stream && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {t("proctor.micLevel")}
            <div className="h-2 flex-1 rounded bg-slate-100"><div className="h-2 rounded bg-emerald-500 transition-all" style={{ width: `${Math.round(mic * 100)}%` }} /></div>
          </div>
        )}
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

function IdentityCard({ identity, isMe, setIsMe }: { identity: CheckinIdentity; isMe: boolean; setIsMe: (v: boolean) => void }) {
  const { t, locale } = useT();
  if (!identity.complete)
    return (
      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
        {t("proctor.idMissing")} <a className="font-semibold underline" href="/ho-so">{t("profile.nav")}</a>
      </p>
    );
  const dob = identity.dob ? new Date(identity.dob).toLocaleDateString(dateLocale(locale)) : "—";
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

function ProctorPanel({ sessionId, mode, stream, pendingServer }: { sessionId: string; mode: ProctorMode; stream: MediaStream; pendingServer: boolean }) {
  const { t } = useT();
  const video = useVideo(stream);
  const [count, setCount] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reading, setReading] = useState<FaceReading | null>(null);
  const [fsLost, setFsLost] = useState(false);
  const outbox = useRef<FormData[]>([]);
  const sending = useRef(false);

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (outbox.current.length) {
        const fd = outbox.current[0];
        const r = fd.has("type") ? await proctorEventAction(fd) : await proctorSnapshotAction(fd);
        if (!r.ok && !r.notReady && r.error !== "BAD_INPUT") return; // retry later
        outbox.current.shift();
      }
    } finally {
      sending.current = false;
    }
  }, []);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let id = 0;
    const p = new Proctor(v, stream, {
      onEvent: (e, photo) => {
        const fd = new FormData();
        fd.set("sessionId", sessionId); fd.set("type", e.type); fd.set("detail", JSON.stringify(e.detail ?? {}));
        if (photo) fd.set("photo", photo, "event.jpg");
        outbox.current.push(fd);
        void flush();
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
        outbox.current.push(fd);
        void flush();
      },
      onReading: setReading,
      onFullscreenLost: () => { if (mode === "theory") setFsLost(true); },
    }, mode);
    void p.start();
    const retry = setInterval(() => void flush(), 10_000);
    return () => { p.stop(); clearInterval(retry); };
  }, [sessionId, stream, video, flush, mode]);

  const ok = reading ? reading.faces === 1 && !reading.lookingAway : true;
  return (
    <>
      <div className="fixed bottom-3 right-3 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
        <video ref={video} muted playsInline className="aspect-[4/3] w-full -scale-x-100 bg-slate-900 object-cover" />
        <div className="flex items-center justify-between px-2 py-1 text-[11px]">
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
