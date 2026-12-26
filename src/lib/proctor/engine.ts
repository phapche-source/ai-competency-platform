"use client";
/**
 * In-browser proctoring: camera + microphone monitoring, face count, head/eye
 * direction, voice activity and browser-integrity signals. Everything runs on
 * the candidate's device (MediaPipe Face Landmarker, self-hosted in /public);
 * only events and periodic JPEG snapshots are sent to the server.
 *
 * A browser cannot truly disable the keyboard or other devices. It can block
 * copy/paste/shortcuts inside the page, require fullscreen, and detect and
 * record when the candidate leaves the page. Hard lockdown needs Safe Exam Browser.
 */
import type { FaceLandmarker as FL, ObjectDetector as OD } from "@mediapipe/tasks-vision";
import type { WatchRule } from "@/lib/exam/room";
import { PROCTOR_EVENTS, type ProctorEventType, type SnapshotKind } from "./types";

export type ProctorEvent = { type: ProctorEventType; at: number; detail?: Record<string, unknown> };
export type FaceReading = { faces: number; lookingAway: boolean; speaking: boolean };

/** theory = closed-book lockdown; practical = AI tools allowed, so leaving the tab and copy/paste are logged, not blocked. */
/** Periodic identity snapshot, compared with the registration photo (exam regulation: every 5 minutes). */
export const SNAPSHOT_EVERY_MS = 5 * 60_000;

export type ProctorMode = "theory" | "practical";
export type ProctorOptions = {
  /** Limits approved by the exam board; anything missing keeps the value built in below. */
  rule?: WatchRule;
  /** Time between two photos when another programme sets its own; it wins over the rule. */
  snapshotMs?: number;
  /** False: the candidate did not agree to face analysis, so the camera only takes the periodic photo. */
  biometric?: boolean;
  /** Slow connection: smaller photos, no object model. */
  light?: () => boolean;
  /** Questions are read aloud with approval, so a voice in the room is expected. */
  aloud?: () => boolean;
};

export type ProctorHooks = {
  onEvent: (e: ProctorEvent, snapshot: Blob | null) => void;
  onSnapshot: (kind: SnapshotKind, jpeg: Blob, faces: number) => void;
  onReading?: (r: FaceReading) => void;
  onFullscreenLost?: () => void;
};

const COOLDOWN_MS: Partial<Record<ProctorEventType, number>> = {
  GAZE_AWAY: 20_000, VOICE_DETECTED: 20_000, AUDIO_ANOMALY: 20_000, NO_FACE: 10_000, MULTI_FACE: 10_000,
  KEYBOARD_SHORTCUT: 5_000, COPY: 5_000, PASTE: 5_000, DEVTOOLS_OPEN: 60_000, PERIPHERAL_DETECTED: 10_000, OBJECT_DETECTED: 30_000,
};
/** Events important enough to attach a photo as evidence. */
const WITH_PHOTO = new Set<ProctorEventType>(["NO_FACE", "MULTI_FACE", "TAB_SWITCH", "GAZE_AWAY", "VOICE_DETECTED", "OBJECT_DETECTED"]);

let landmarkerPromise: Promise<FL> | null = null;
export function loadFaceLandmarker(): Promise<FL> {
  landmarkerPromise ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    return FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task", delegate: "GPU" },
      runningMode: "VIDEO",
      numFaces: 3,
      outputFaceBlendshapes: true,
    });
  })().catch((e) => {
    landmarkerPromise = null; // a failed download may be tried again
    throw e;
  });
  return landmarkerPromise;
}

let detectorPromise: Promise<OD> | null = null;
/** Finds phones, books and second computers in the picture, on the candidate's own machine. */
function loadObjectDetector(): Promise<OD> {
  detectorPromise ??= (async () => {
    const { ObjectDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    return ObjectDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: "/mediapipe/object_detector.tflite" },
      runningMode: "IMAGE", scoreThreshold: 0.5, categoryAllowlist: ["cell phone", "book", "laptop"],
    });
  })().catch((e) => {
    detectorPromise = null;
    throw e;
  });
  return detectorPromise;
}

export async function openMedia(pick: { videoId?: string; audioId?: string } = {}): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user", ...(pick.videoId ? { deviceId: { exact: pick.videoId } } : {}) },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(pick.audioId ? { deviceId: { exact: pick.audioId } } : {}) },
  });
}

export function captureJpeg(video: HTMLVideoElement, width = 480, quality = 0.72): Promise<Blob | null> {
  const h = Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * width) || 360;
  const c = document.createElement("canvas");
  c.width = width; c.height = h;
  c.getContext("2d")?.drawImage(video, 0, 0, width, h);
  return new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", quality));
}

type Landmarks = { x: number; y: number }[];
type Shapes = { categoryName: string; score: number }[];

export type LiveStep = "blink" | "left" | "right";
/** One step of the "real person" check: a printed photo cannot blink or turn its head when asked. */
export function liveStepDone(step: LiveStep, lm: Landmarks, shapes: Shapes | undefined): boolean {
  if (step === "blink") {
    const s = (n: string) => shapes?.find((c) => c.categoryName === n)?.score ?? 0;
    return (s("eyeBlinkLeft") + s("eyeBlinkRight")) / 2 > 0.5;
  }
  const L = lm[33], R = lm[263], nose = lm[1];
  if (!L || !R || !nose) return false;
  const yaw = (nose.x - L.x) / (R.x - L.x || 1e-6);
  return step === "left" ? yaw > 0.66 : yaw < 0.34;
}

/** True when the head is turned or the eyes look well off the screen. */
export function isLookingAway(lm: Landmarks, shapes: Shapes | undefined): boolean {
  const L = lm[33], R = lm[263], nose = lm[1], chin = lm[152], brow = lm[10];
  if (!L || !R || !nose || !chin || !brow) return false;
  const yaw = (nose.x - L.x) / (R.x - L.x || 1e-6); // ~0.5 when facing the camera
  const pitch = (nose.y - brow.y) / (chin.y - brow.y || 1e-6); // ~0.5 when level
  if (Math.abs(yaw - 0.5) > 0.22 || pitch < 0.3 || pitch > 0.72) return true;
  if (!shapes) return false;
  const s = (n: string) => shapes.find((c) => c.categoryName === n)?.score ?? 0;
  const side = Math.max((s("eyeLookOutLeft") + s("eyeLookInRight")) / 2, (s("eyeLookInLeft") + s("eyeLookOutRight")) / 2);
  return side > 0.65 || (s("eyeLookUpLeft") + s("eyeLookUpRight")) / 2 > 0.65;
}

export function countFaces(fl: FL, video: HTMLVideoElement, now = performance.now()) {
  const r = fl.detectForVideo(video, now);
  return { faces: r.faceLandmarks.length, landmarks: r.faceLandmarks[0], shapes: r.faceBlendshapes?.[0]?.categories };
}

export class Proctor {
  private stopFns: (() => void)[] = [];
  private last = new Map<ProctorEventType, number>();
  private noFaceSince = 0;
  private multiSince = 0;
  private awaySince = 0;
  private voiceMs = 0;
  private stopped = false;

  constructor(private video: HTMLVideoElement, private stream: MediaStream, private hooks: ProctorHooks, private mode: ProctorMode = "theory", private opt: ProctorOptions = {}) {}

  private every() {
    return this.opt.snapshotMs ?? Math.max(1, this.opt.rule?.snapshot_min ?? SNAPSHOT_EVERY_MS / 60_000) * 60_000;
  }

  private photo() {
    return this.opt.light?.() ? captureJpeg(this.video, 320, 0.5) : captureJpeg(this.video);
  }

  async start() {
    this.watchBrowser();
    this.watchTracks();
    this.watchAudio();
    this.scheduleSnapshot();
    if (this.opt.biometric === false) return;
    this.watchObjects();
    try {
      const fl = await loadFaceLandmarker();
      if (!this.stopped) this.watchFace(fl);
    } catch (e) {
      this.emit("SNAPSHOT_FAILED", { reason: "face_model", message: String(e).slice(0, 200) });
    }
  }

  stop() {
    this.stopped = true;
    for (const f of this.stopFns.splice(0)) f();
  }

  private async emit(type: ProctorEventType, detail?: Record<string, unknown>) {
    const now = Date.now();
    const cd = COOLDOWN_MS[type] ?? 3_000;
    if (now - (this.last.get(type) ?? 0) < cd) return;
    this.last.set(type, now);
    const photo = WITH_PHOTO.has(type) ? await this.photo().catch(() => null) : null;
    const relaxed = (this.mode === "practical" && ["TAB_SWITCH", "COPY", "PASTE", "KEYBOARD_SHORTCUT", "FULLSCREEN_EXIT"].includes(type))
      || (type === "VOICE_DETECTED" && !!this.opt.aloud?.());
    this.hooks.onEvent({ type, at: now, detail: { ...detail, mode: this.mode, severity: relaxed ? "info" : PROCTOR_EVENTS[type] } }, relaxed ? null : photo);
  }

  private on<K extends keyof WindowEventMap>(target: Window, ev: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions): void;
  private on(target: Document | EventTarget, ev: string, fn: (e: Event) => void, opts?: AddEventListenerOptions): void;
  private on(target: EventTarget, ev: string, fn: (e: never) => void, opts?: AddEventListenerOptions) {
    const h = fn as EventListener;
    target.addEventListener(ev, h, opts);
    this.stopFns.push(() => target.removeEventListener(ev, h, opts));
  }

  private watchObjects() {
    let seen = "", busy = false;
    const timer = setInterval(async () => {
      if (busy || this.stopped || this.opt.light?.() || this.video.readyState < 2) return;
      busy = true;
      try {
        const found = (await loadObjectDetector()).detect(this.video).detections.map((d) => d.categories[0]).filter(Boolean).sort((a, b) => b.score - a.score)[0];
        // Two looks in a row must agree: a single frame is often wrong.
        if (found && found.categoryName === seen && !this.stopped) this.emit("OBJECT_DETECTED", { object: found.categoryName, score: Math.round(found.score * 100) });
        seen = found?.categoryName ?? "";
      } catch { /* the model could not load; every other check goes on */ }
      busy = false;
    }, 4000);
    this.stopFns.push(() => clearInterval(timer));
  }

  private watchBrowser() {
    let lost = 0;
    this.on(window, "offline", () => { lost ||= Date.now(); });
    this.on(window, "online", () => {
      if (lost) this.emit("NETWORK_DROP", { seconds: Math.round((Date.now() - lost) / 1000) });
      lost = 0;
    });
    this.on(document, "visibilitychange", () => {
      if (document.visibilityState === "hidden") this.emit("TAB_SWITCH", { reason: "hidden" });
    });
    this.on(window, "blur", () => {
      if (document.visibilityState === "visible") this.emit("TAB_SWITCH", { reason: "blur" });
    });
    this.on(document, "fullscreenchange", () => {
      if (!document.fullscreenElement) {
        this.emit("FULLSCREEN_EXIT");
        this.hooks.onFullscreenLost?.();
      }
    });
    const lock = this.mode === "theory";
    for (const ev of ["copy", "cut"] as const)
      this.on(document, ev, (e) => { if (lock) e.preventDefault(); this.emit("COPY"); });
    this.on(document, "paste", (e) => { if (lock) e.preventDefault(); this.emit("PASTE"); });
    if (lock) {
      this.on(document, "contextmenu", (e) => e.preventDefault());
      this.on(document, "dragstart", (e) => e.preventDefault());
    }
    if (lock) this.on(window, "keydown", (e) => {
      const k = e.key;
      const blocked = e.ctrlKey || e.metaKey || e.altKey || k === "F12" || k === "PrintScreen" || k === "Meta" || k === "OS";
      if (!blocked || ["Control", "Shift", "Alt"].includes(k)) return;
      e.preventDefault();
      this.emit("KEYBOARD_SHORTCUT", { key: [e.ctrlKey && "Ctrl", e.metaKey && "Meta", e.altKey && "Alt", k].filter(Boolean).join("+") });
    }, { capture: true });
    this.on(window, "keyup", (e) => { if (e.key === "PrintScreen") this.emit("KEYBOARD_SHORTCUT", { key: "PrintScreen" }); });

    const scr = window.screen as Screen & { isExtended?: boolean };
    const checkScreens = () => { if (scr.isExtended) this.emit("SECOND_DISPLAY"); };
    checkScreens();
    if ("onchange" in scr) this.on(scr as unknown as EventTarget, "change", checkScreens);

    const devtools = setInterval(() => {
      if (window.outerWidth - window.innerWidth > 200 || window.outerHeight - window.innerHeight > 260) this.emit("DEVTOOLS_OPEN");
    }, 3000);
    this.stopFns.push(() => clearInterval(devtools));

    const countDevices = async () => {
      const d = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      return { video: d.filter((x) => x.kind === "videoinput").length, audio: d.filter((x) => x.kind === "audioinput").length };
    };
    let base: { video: number; audio: number } | null = null;
    countDevices().then((c) => (base = c));
    this.on(navigator.mediaDevices, "devicechange", async () => {
      const c = await countDevices();
      this.emit("PERIPHERAL_DETECTED", { before: base, after: c });
      base = c;
    });
  }

  private watchTracks() {
    for (const t of this.stream.getTracks()) {
      const type: ProctorEventType = t.kind === "video" ? "CAMERA_OFF" : "MIC_OFF";
      this.on(t, "ended", () => this.emit(type, { reason: "ended" }));
      this.on(t, "mute", () => this.emit(type, { reason: "muted" }));
    }
  }

  private watchFace(fl: FL) {
    let raf = 0;
    let lastRun = 0;
    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick);
      if (ts - lastRun < 500 || this.video.readyState < 2) return;
      lastRun = ts;
      let faces = 0, away = false;
      try {
        const r = countFaces(fl, this.video, ts);
        faces = r.faces;
        away = faces === 1 && r.landmarks ? isLookingAway(r.landmarks, r.shapes) : false;
      } catch { return; }
      const now = Date.now();
      this.noFaceSince = faces === 0 ? this.noFaceSince || now : 0;
      this.multiSince = faces > 1 ? this.multiSince || now : 0;
      this.awaySince = away ? this.awaySince || now : 0;
      if (this.noFaceSince && now - this.noFaceSince > (this.opt.rule?.no_face_s ?? 4) * 1000) this.emit("NO_FACE");
      if (this.multiSince && now - this.multiSince > (this.opt.rule?.multi_face_s ?? 1.5) * 1000) this.emit("MULTI_FACE", { faces });
      if (this.awaySince && now - this.awaySince > (this.opt.rule?.gaze_s ?? 3) * 1000) this.emit("GAZE_AWAY");
      this.hooks.onReading?.({ faces, lookingAway: away, speaking: this.voiceMs > 800 });
    };
    raf = requestAnimationFrame(tick);
    this.stopFns.push(() => cancelAnimationFrame(raf));
  }

  private watchAudio() {
    if (!this.stream.getAudioTracks().length) return;
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(this.stream);
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    const freq = new Float32Array(an.frequencyBinCount);
    const binHz = ctx.sampleRate / an.fftSize;
    let floor = -70; // adaptive noise floor (dB)
    const timer = setInterval(() => {
      if (ctx.state === "suspended") void ctx.resume();
      an.getFloatFrequencyData(freq);
      let voice = 0, all = 0, peak = 0;
      for (let i = 1; i < freq.length; i++) {
        const p = 10 ** (freq[i] / 10);
        all += p;
        const hz = i * binHz;
        if (hz >= 300 && hz <= 3400) { voice += p; peak = Math.max(peak, p); }
      }
      const tonal = peak / (voice || 1e-12) > 0.35; // beeps/whistles are one narrow peak, speech is spread out
      const db = 10 * Math.log10(voice || 1e-12);
      const ratio = voice / (all || 1e-12);
      const speaking = db > floor + 18 && ratio > 0.55 && !tonal;
      if (!speaking) floor = floor * 0.98 + db * 0.02;
      this.voiceMs = speaking ? this.voiceMs + 200 : Math.max(0, this.voiceMs - 100);
      if (this.voiceMs > (this.opt.rule?.voice_s ?? 2.5) * 1000) {
        this.emit("VOICE_DETECTED", { level_db: Math.round(db - floor) });
        this.voiceMs = 0;
      }
    }, 200);
    this.stopFns.push(() => { clearInterval(timer); void ctx.close(); });
  }

  private scheduleSnapshot() {
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(async () => {
        if (this.stopped) return;
        const jpeg = await this.photo().catch(() => null);
        if (jpeg) this.hooks.onSnapshot("periodic", jpeg, -1);
        else this.emit("SNAPSHOT_FAILED");
        next();
      }, this.every() * (0.9 + Math.random() * 0.2)); // every ~5 min (±10%) unless the exam rule or the programme sets another interval, for the face match against the registration photo
    };
    next();
    this.stopFns.push(() => clearTimeout(t));
  }
}
