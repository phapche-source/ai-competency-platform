"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { captureJpeg } from "@/lib/proctor/engine";
import type { BookingCard } from "@/lib/booking/types";
import { compareAtDeskAction, decideAction } from "./actions";

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

/** Search box + QR scanner (uses the browser's BarcodeDetector where available). */
export function ScanBox({ q, d }: { q: string; d: string }) {
  const { t } = useT();
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const supported = typeof window !== "undefined" && "BarcodeDetector" in window;

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null;
    let stop = false;
    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).catch(() => null);
      if (!stream || !video.current) { setScanning(false); return; }
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
      const det = new (window as unknown as { BarcodeDetector: new (o: object) => Detector }).BarcodeDetector({ formats: ["qr_code"] });
      while (!stop) {
        const codes = await det.detect(video.current).catch(() => []);
        if (codes[0]?.rawValue) { router.push(`/quan-tri/check-in?q=${encodeURIComponent(codes[0].rawValue)}${d ? `&d=${d}` : ""}`); setScanning(false); break; }
        await new Promise((r) => setTimeout(r, 300));
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((x) => x.stop()); };
  }, [scanning, router, d]);

  return (
    <div className="card space-y-3">
      <form className="flex flex-wrap gap-2" action="/quan-tri/check-in">
        <input name="q" defaultValue={q} className="input max-w-sm" placeholder={t("ci.searchPh")} autoFocus />
        <input name="d" type="date" defaultValue={d} className="input max-w-44" />
        <button className="btn">{t("ci.search")}</button>
        {supported && <button type="button" className="btn-ghost" onClick={() => setScanning((s) => !s)}>{scanning ? t("ci.stopScan") : t("ci.scan")}</button>}
      </form>
      {scanning && <video ref={video} muted playsInline className="w-full max-w-sm rounded-lg bg-black" />}
    </div>
  );
}

export function DeskCard({ b, portrait, front, expanded }: { b: BookingCard; portrait: string | null; front: string | null; expanded: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(expanded);
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (video.current && camera) { video.current.srcObject = camera; void video.current.play().catch(() => {}); }
    return () => camera?.getTracks().forEach((x) => x.stop());
  }, [camera]);

  const openCamera = async () => {
    setMsg(null);
    try { setCamera(await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 } } })); } catch { setMsg(t("desk.noCamera")); }
  };

  const take = async () => {
    if (!video.current) return;
    const jpeg = await captureJpeg(video.current, 720, 0.88);
    setCamera(null);
    if (!jpeg) return;
    setShot(URL.createObjectURL(jpeg));
    const fd = new FormData();
    fd.set("portrait_ref", b.portrait_ref ?? "");
    fd.set("photo", new File([jpeg], "desk.jpg", { type: "image/jpeg" }));
    start(async () => {
      const r = await compareAtDeskAction(fd);
      setScore(r.score);
      if (r.score == null) setMsg(t("ci.noScore"));
    });
  };

  const decide = (decision: "VERIFIED" | "REJECTED" | "ESCALATED") => {
    const fd = new FormData();
    fd.set("booking_id", b.id);
    fd.set("decision", decision);
    fd.set("note", note);
    if (score != null) fd.set("score", String(score));
    start(async () => {
      const r = await decideAction(fd);
      setMsg(r.error ?? t("ci.saved"));
    });
  };

  const today = b.exam_date === new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  const done = b.identity_status === "MANUAL_VERIFIED";
  const pct = score != null ? Math.round(score * 100) : null;
  const scoreCls = pct == null ? "" : pct >= 90 ? "bg-emerald-100 text-emerald-800" : pct >= 60 ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800";

  return (
    <div className={`card space-y-3 ${done ? "border-emerald-300" : ""}`}>
      <button type="button" className="flex w-full flex-wrap items-center gap-3 text-left text-sm" onClick={() => setOpen(!open)}>
        <span className="font-mono font-semibold">{b.candidate_code}</span>
        <span className="font-medium">{b.full_name}</span>
        <span className="text-slate-500">{b.start_time} · {b.center_name}{b.room_name ? ` · ${b.room_name}` : ""}</span>
        <span className={`badge ml-auto ${done ? "!bg-emerald-100 !text-emerald-800" : b.identity_status === "PENDING" ? "" : "!bg-red-100 !text-red-800"}`}>{t(`ci.st.${b.identity_status}`)}</span>
      </button>
      {open && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Figure label={t("ci.submitted")}>{portrait ? <img src={portrait} alt="" className="h-full w-full object-cover" /> : <span className="text-xs text-slate-400">{t("ci.noPhoto")}</span>}</Figure>
            <Figure label={t("ci.camera")}>
              {camera ? <video ref={video} muted playsInline className="h-full w-full -scale-x-100 object-cover" />
                : shot ? <img src={shot} alt="" className="h-full w-full object-cover" /> : <span className="text-xs text-slate-400">—</span>}
            </Figure>
            <Figure label={t("ci.cccd")} wide>{front ? <img src={front} alt="" className="h-full w-full object-contain" /> : <span className="text-xs text-slate-400">{t("ci.noPhoto")}</span>}</Figure>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {camera ? <button type="button" className="btn" onClick={take}>{t("ci.capture")}</button>
              : <button type="button" className="btn-ghost" onClick={openCamera}>{shot ? t("ci.retake") : t("ci.openCamera")}</button>}
            {pct != null && <span className={`rounded-full px-3 py-1 font-semibold ${scoreCls}`}>{t("ci.match", { pct })}</span>}
            <a className="btn-ghost" href={`/quan-tri/cam-ket/pdf?d=${b.exam_date}&code=${encodeURIComponent(b.candidate_code)}`}>{t("dc.print")}</a>
            <span className="text-slate-500">{t("ci.dob")}: {b.date_of_birth ? new Date(b.date_of_birth).toLocaleDateString("vi-VN") : "—"} · {t("ci.phone")}: {b.phone}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <input className="input max-w-md" placeholder={t("ci.notePh")} value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="btn" disabled={pending || !today} onClick={() => decide("VERIFIED")}>{t("ci.verify")}</button>
            <button type="button" className="btn-ghost" disabled={pending} onClick={() => decide("ESCALATED")}>{t("ci.escalate")}</button>
            <button type="button" className="btn-ghost !text-red-700" disabled={pending} onClick={() => decide("REJECTED")}>{t("ci.reject")}</button>
          </div>
          {!today && <p className="text-sm text-amber-800">{t("ops.ciNotToday", { date: b.exam_date.split("-").reverse().join("/") })}</p>}
          <p className="text-xs text-slate-500">{t("ci.rule")}</p>
          {msg && <p className="text-sm">{msg}</p>}
        </>
      )}
    </div>
  );
}

function Figure({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <figure className="space-y-1">
      <div className={`flex items-center justify-center overflow-hidden rounded-lg bg-slate-100 ${wide ? "aspect-[86/54]" : "aspect-[3/4]"}`}>{children}</div>
      <figcaption className="text-xs text-slate-500">{label}</figcaption>
    </figure>
  );
}
