"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { loadFaceLandmarker, openMedia, type ProctorMode } from "@/lib/proctor/engine";

type Status = "pending" | "ok" | "warn" | "fail";

export type DeviceReport = {
  at: string;
  browser: { ok: boolean; mobile: boolean };
  camera: { label: string; width: number; height: number; luma: number };
  mic: { label: string; peak: number };
  speaker: boolean;
  network: { online: boolean; latencyMs: number | null; mbps: number | null };
  screen: { extended: boolean; width: number; height: number };
};

const MIN_LUMA = 45, MAX_LUMA = 225, MIC_PASS = 0.18;

/**
 * "Test thiết bị": camera, micro, loa, mạng, màn hình. Runs before check-in so a
 * broken device is found before the exam clock starts. Hands the working stream on.
 */
export function DeviceTest({ mode, onDone }: { mode: ProctorMode; onDone: (stream: MediaStream, report: DeviceReport) => void }) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const handed = useRef(false);
  const live = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [mediaErr, setMediaErr] = useState<string | null>(null);
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [camId, setCamId] = useState("");
  const [micId, setMicId] = useState("");
  const [luma, setLuma] = useState(-1);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [level, setLevel] = useState(0);
  const [peak, setPeak] = useState(0);
  const [speaker, setSpeaker] = useState<"idle" | "playing" | "asked" | "ok" | "no">("idle");
  const [net, setNet] = useState<{ st: Status; latency: number | null; mbps: number | null }>({ st: "pending", latency: null, mbps: null });
  const [scr, setScr] = useState({ extended: false, w: 0, h: 0 });

  // The server cannot see the browser: show "checking" until this page runs, so both sides draw the same text.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const mobile = mounted && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const browserOk = mounted && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia && typeof AudioContext !== "undefined";

  // Open (or re-open with the chosen devices) the camera + micro.
  const open = useCallback(async (pick: { videoId?: string; audioId?: string }) => {
    setMediaErr(null);
    try {
      const s = await openMedia(pick);
      live.current?.getTracks().forEach((tr) => tr.stop());
      live.current = s;
      setStream(s);
      setPeak(0);
      const list = await navigator.mediaDevices.enumerateDevices();
      setCams(list.filter((d) => d.kind === "videoinput"));
      setMics(list.filter((d) => d.kind === "audioinput"));
      setCamId(s.getVideoTracks()[0]?.getSettings().deviceId ?? "");
      setMicId(s.getAudioTracks()[0]?.getSettings().deviceId ?? "");
    } catch (e) {
      const name = (e as DOMException)?.name;
      setMediaErr(name === "NotAllowedError" ? "dev.errDenied" : name === "NotFoundError" || name === "OverconstrainedError" ? "dev.errMissing" : name === "NotReadableError" ? "dev.errBusy" : "dev.errOther");
    }
  }, []);

  // Fetch the face model while the candidate tests the devices, so check-in does not wait for it.
  useEffect(() => { void loadFaceLandmarker().catch(() => {}); }, []);

  // Release the devices if the candidate leaves without finishing.
  useEffect(() => () => { if (!handed.current) live.current?.getTracks().forEach((tr) => tr.stop()); }, []);

  // Camera preview + brightness.
  useEffect(() => {
    const v = video.current;
    if (!v || !stream) return;
    v.srcObject = stream;
    void v.play().catch(() => {});
    const c = document.createElement("canvas");
    c.width = 64; c.height = 48;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const id = setInterval(() => {
      if (!ctx || v.readyState < 2) return;
      ctx.drawImage(v, 0, 0, 64, 48);
      const d = ctx.getImageData(0, 0, 64, 48).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      setLuma(Math.round(sum / (d.length / 4)));
      setSize({ w: v.videoWidth, h: v.videoHeight });
    }, 500);
    return () => clearInterval(id);
  }, [stream]);

  // Micro level.
  useEffect(() => {
    if (!stream?.getAudioTracks().length) return;
    const ac = new AudioContext();
    const an = ac.createAnalyser();
    ac.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const id = setInterval(() => {
      an.getByteTimeDomainData(buf);
      let p = 0;
      for (const b of buf) p = Math.max(p, Math.abs(b - 128));
      const lv = Math.min(1, p / 64);
      setLevel(lv);
      setPeak((old) => Math.max(old, lv));
    }, 120);
    return () => { clearInterval(id); void ac.close(); };
  }, [stream]);

  // Network: latency (median of 5) and a 512 KB download.
  const testNet = useCallback(async () => {
    setNet({ st: "pending", latency: null, mbps: null });
    if (!navigator.onLine) return setNet({ st: "fail", latency: null, mbps: null });
    try {
      const times: number[] = [];
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        await fetch(`/api/ping?n=${Date.now()}${i}`, { cache: "no-store" }).then((r) => r.text());
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      const latency = Math.round(times[2]);
      const bytes = 512 * 1024;
      const t0 = performance.now();
      const buf = await fetch(`/api/ping?bytes=${bytes}&n=${Date.now()}`, { cache: "no-store" }).then((r) => r.arrayBuffer());
      const secs = Math.max(0.001, (performance.now() - t0) / 1000);
      const mbps = Math.round(((buf.byteLength * 8) / secs / 1e6) * 10) / 10;
      setNet({ st: latency < 800 && mbps >= 1 ? "ok" : "warn", latency, mbps });
    } catch {
      setNet({ st: "fail", latency: null, mbps: null });
    }
  }, []);

  // Screen: second display and window size.
  useEffect(() => {
    const s = window.screen as Screen & { isExtended?: boolean; addEventListener?: (e: string, f: () => void) => void; removeEventListener?: (e: string, f: () => void) => void };
    const read = () => setScr({ extended: !!s.isExtended, w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener("resize", read);
    s.addEventListener?.("change", read);
    void testNet();
    return () => { window.removeEventListener("resize", read); s.removeEventListener?.("change", read); };
  }, [testNet]);

  const playTone = async () => {
    setSpeaker("playing");
    const ac = new AudioContext();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t0 = ac.currentTime + i * 0.35;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.35, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
      o.connect(g).connect(ac.destination);
      o.start(t0); o.stop(t0 + 0.34);
    });
    setTimeout(() => { void ac.close(); setSpeaker("asked"); }, notes.length * 350 + 200);
  };

  const camSt: Status = !stream ? (mediaErr ? "fail" : "pending") : luma < 0 ? "pending" : luma < MIN_LUMA || luma > MAX_LUMA ? "warn" : "ok";
  const micSt: Status = !stream ? (mediaErr ? "fail" : "pending") : peak >= MIC_PASS ? "ok" : "pending";
  const spkSt: Status = speaker === "ok" ? "ok" : speaker === "no" ? "fail" : "pending";
  const scrSt: Status = mode === "theory" && scr.extended ? "fail" : scr.w > 0 && scr.w < 1000 ? "warn" : "ok";
  const brSt: Status = !mounted ? "pending" : !browserOk ? "fail" : mobile ? "warn" : "ok";
  const ready = brSt !== "fail" && !!stream && camSt !== "pending" && camSt !== "fail" && micSt === "ok" && spkSt === "ok" && net.st !== "fail" && net.st !== "pending" && scrSt !== "fail";
  const passed = [brSt, camSt, micSt, spkSt, net.st, scrSt].filter((x) => x === "ok" || x === "warn").length;

  const finish = () => {
    if (!stream || !ready) return;
    handed.current = true;
    onDone(stream, {
      at: new Date().toISOString(),
      browser: { ok: browserOk, mobile },
      camera: { label: stream.getVideoTracks()[0]?.label ?? "", width: size.w, height: size.h, luma },
      mic: { label: stream.getAudioTracks()[0]?.label ?? "", peak: Math.round(peak * 100) / 100 },
      speaker: true,
      network: { online: navigator.onLine, latencyMs: net.latency, mbps: net.mbps },
      screen: { extended: scr.extended, width: scr.w, height: scr.h },
    });
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_380px]">
      <div className="card space-y-4">
        <div>
          <h1 className="text-xl font-bold">{t("dev.title")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("dev.lead")}</p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <div className="h-2 flex-1 rounded bg-slate-100"><div className="h-2 rounded bg-emerald-500 transition-all" style={{ width: `${Math.round((passed / 6) * 100)}%` }} /></div>
          <span className="text-slate-500">{t("dev.progress", { n: passed, total: 6 })}</span>
        </div>

        <ul className="divide-y divide-slate-100">
          <Row st={brSt} title={t("dev.browser")} detail={!mounted ? "…" : t(!browserOk ? "dev.browserBad" : mobile ? "dev.browserMobile" : "dev.browserOk")} />

          <Row st={camSt} title={t("dev.camera")}
            detail={!stream ? t((mediaErr as MessageKey) ?? "dev.cameraAsk") : camSt === "warn" ? t(luma < MIN_LUMA ? "dev.tooDark" : "dev.tooBright") : camSt === "ok" ? t("dev.cameraOk", { w: size.w, h: size.h }) : t("dev.checking")}>
            {cams.length > 1 && <DeviceSelect value={camId} list={cams} onChange={(id) => void open({ videoId: id, audioId: micId })} label={t("dev.chooseCamera")} />}
          </Row>

          <Row st={micSt} title={t("dev.mic")} detail={!stream ? t("dev.micAsk") : micSt === "ok" ? t("dev.micOk") : t("dev.micSay")}>
            {stream && (
              <div className="mt-2 flex items-center gap-2">
                <div className="h-2 flex-1 rounded bg-slate-100"><div className={`h-2 rounded transition-all ${level >= MIC_PASS ? "bg-emerald-500" : "bg-slate-400"}`} style={{ width: `${Math.round(level * 100)}%` }} /></div>
              </div>
            )}
            {mics.length > 1 && <DeviceSelect value={micId} list={mics} onChange={(id) => void open({ videoId: camId, audioId: id })} label={t("dev.chooseMic")} />}
          </Row>

          <Row st={spkSt} title={t("dev.speaker")} detail={t(speaker === "no" ? "dev.speakerNo" : speaker === "ok" ? "dev.speakerOk" : "dev.speakerAsk")}>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn-ghost text-sm" disabled={speaker === "playing"} onClick={() => void playTone()}>
                {t(speaker === "playing" ? "dev.playing" : "dev.play")}
              </button>
              {(speaker === "asked" || speaker === "no") && (
                <>
                  <button type="button" className="btn text-sm" onClick={() => setSpeaker("ok")}>{t("dev.heard")}</button>
                  <button type="button" className="btn-ghost text-sm" onClick={() => setSpeaker("no")}>{t("dev.notHeard")}</button>
                </>
              )}
            </div>
          </Row>

          <Row st={net.st} title={t("dev.network")}
            detail={net.st === "pending" ? t("dev.checking") : net.st === "fail" ? t("dev.netFail") : t(net.st === "ok" ? "dev.netOk" : "dev.netSlow", { ms: net.latency ?? 0, mbps: net.mbps ?? 0 })}>
            {net.st !== "pending" && <button type="button" className="mt-2 text-sm text-[var(--brand)] underline" onClick={() => void testNet()}>{t("dev.retest")}</button>}
          </Row>

          <Row st={scrSt} title={t("dev.screen")} detail={t(scr.extended ? (mode === "theory" ? "dev.screenSecond" : "dev.screenSecondWarn") : scrSt === "warn" ? "dev.screenSmall" : "dev.screenOk")} />
        </ul>
      </div>

      <div className="card space-y-3">
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-900">
          <video ref={video} muted playsInline className="h-full w-full -scale-x-100 object-cover" />
          {!stream && <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-slate-300">{t("dev.previewEmpty")}</div>}
        </div>
        {!stream && <button type="button" className="btn w-full justify-center" onClick={() => void open({})}>{t("proctor.allowCamera")}</button>}
        {mediaErr && <p className="text-sm text-red-600">{t(mediaErr as MessageKey)}</p>}
        <button type="button" className="btn w-full justify-center" disabled={!ready} onClick={finish}>{t("dev.continue")}</button>
        {!ready && <p className="text-xs text-slate-500">{t("dev.needAll")}</p>}
        <details className="text-xs text-slate-500">
          <summary className="cursor-pointer">{t("dev.tipsTitle")}</summary>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            <li>{t("dev.tip1")}</li><li>{t("dev.tip2")}</li><li>{t("dev.tip3")}</li><li>{t("dev.tip4")}</li>
          </ul>
        </details>
      </div>
    </div>
  );
}

function Row({ st, title, detail, children }: { st: Status; title: string; detail: string; children?: React.ReactNode }) {
  const icon = { ok: "✓", warn: "!", fail: "✕", pending: "…" }[st];
  const color = { ok: "bg-emerald-600 text-white", warn: "bg-amber-500 text-white", fail: "bg-red-600 text-white", pending: "bg-slate-200 text-slate-600" }[st];
  return (
    <li className="flex gap-3 py-3">
      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${color}`}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className={`text-sm ${st === "fail" ? "text-red-600" : st === "warn" ? "text-amber-700" : "text-slate-600"}`}>{detail}</p>
        {children}
      </div>
    </li>
  );
}

function DeviceSelect({ value, list, onChange, label }: { value: string; list: MediaDeviceInfo[]; onChange: (id: string) => void; label: string }) {
  return (
    <label className="mt-2 flex items-center gap-2 text-xs text-slate-500">
      {label}
      <select className="input max-w-xs py-1 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
        {list.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `#${i + 1}`}</option>)}
      </select>
    </label>
  );
}
