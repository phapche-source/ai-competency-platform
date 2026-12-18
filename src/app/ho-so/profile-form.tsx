"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { captureJpeg } from "@/lib/proctor/engine";
import { saveProfileAction } from "./actions";

type Initial = { fullName: string; dob: string; portraitUrl: string | null; consents: { bio: boolean; id: boolean; rec: boolean } };

export function ProfileForm({ initial }: { initial: Initial }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveProfileAction, undefined);
  const [preview, setPreview] = useState<string | null>(initial.portraitUrl);
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const portraitInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (video.current && camera) { video.current.srcObject = camera; void video.current.play().catch(() => {}); }
    return () => camera?.getTracks().forEach((tr) => tr.stop());
  }, [camera]);

  const openCamera = async () => {
    try { setCamera(await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, facingMode: "user" } })); }
    catch { setCamera(null); }
  };

  const shoot = async () => {
    if (!video.current || !portraitInput.current) return;
    const jpeg = await captureJpeg(video.current, 720, 0.9);
    if (!jpeg) return;
    const file = new File([jpeg], "portrait.jpg", { type: "image/jpeg" });
    const dt = new DataTransfer();
    dt.items.add(file);
    portraitInput.current.files = dt.files;
    setPreview(URL.createObjectURL(file));
    setCamera(null);
  };

  return (
    <form action={action} className="space-y-6">
      <section className="card grid gap-4 sm:grid-cols-2">
        <label className="block text-sm sm:col-span-2">{t("profile.fullName")}
          <input name="full_name" required defaultValue={initial.fullName} className="input mt-1" autoComplete="name" />
        </label>
        <label className="block text-sm">{t("profile.dob")}
          <input name="dob" type="date" defaultValue={initial.dob} className="input mt-1" />
        </label>
        <label className="block text-sm">{t("profile.idNumber")}
          <input name="national_id" inputMode="numeric" pattern="[0-9 ]{9,15}" className="input mt-1" autoComplete="off" />
        </label>
      </section>

      <section className="card space-y-3">
        <p className="font-semibold">{t("profile.portrait")}</p>
        <p className="text-sm text-slate-500">{t("profile.portraitHint")}</p>
        <div className="flex flex-wrap items-start gap-4">
          <div className="aspect-[3/4] w-40 overflow-hidden rounded-lg bg-slate-100">
            {camera ? <video ref={video} muted playsInline className="h-full w-full -scale-x-100 object-cover" />
              : preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : null}
          </div>
          <div className="space-y-2">
            {camera ? (
              <button type="button" className="btn" onClick={shoot}>{t("profile.takePhoto")}</button>
            ) : (
              <button type="button" className="btn-ghost" onClick={openCamera}>{preview ? t("profile.retake") : t("profile.takePhoto")}</button>
            )}
            <label className="block text-sm text-slate-600">{t("profile.upload")}
              <input ref={portraitInput} name="portrait" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block text-sm"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) setPreview(URL.createObjectURL(f)); }} />
            </label>
          </div>
        </div>
      </section>

      <section className="card grid gap-4 sm:grid-cols-2">
        <DocInput name="cccd_front" label={t("profile.cccdFront")} />
        <DocInput name="cccd_back" label={t("profile.cccdBack")} />
      </section>

      <section className="card space-y-3 text-sm">
        <Consent name="c_bio" label={t("profile.consentBio")} initial={initial.consents.bio} />
        <Consent name="c_id" label={t("profile.consentId")} initial={initial.consents.id} />
        <Consent name="c_rec" label={t("profile.consentRec")} initial={initial.consents.rec} />
        <p className="text-xs text-slate-500">{t("profile.privacy")}</p>
      </section>

      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t("profile.saved")}</p>}
      <button className="btn" disabled={pending}>{pending ? t("profile.saving") : t("profile.save")}</button>
    </form>
  );
}

function DocInput({ name, label }: { name: string; label: string }) {
  const [src, setSrc] = useState<string | null>(null);
  return (
    <label className="block space-y-2 text-sm">
      <span className="font-medium">{label}</span>
      <div className="aspect-[86/54] overflow-hidden rounded-lg bg-slate-100">{src && <img src={src} alt="" className="h-full w-full object-cover" />}</div>
      <input name={name} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="block text-sm"
        onChange={(e) => { const f = e.target.files?.[0]; setSrc(f ? URL.createObjectURL(f) : null); }} />
    </label>
  );
}

function Consent({ name, label, initial }: { name: string; label: string; initial: boolean }) {
  return (
    <label className="flex items-start gap-2">
      <input type="checkbox" name={name} defaultChecked={initial} className="mt-1" />
      <span>{label}</span>
    </label>
  );
}
