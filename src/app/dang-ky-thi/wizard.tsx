"use client";
import { dateLocale } from "@/i18n/config";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { captureJpeg } from "@/lib/proctor/engine";
import { compressImage } from "@/lib/booking/compress";
import { centerText, EXAM_FEE_VND, formatExamDate, formatVnd, mapsUrl, MIN_LEAD_DAYS, REFUND_POLICY_URL, shiftLabel, type Center, type Slot } from "@/lib/booking/types";
import { checkPhotosAction, readCccdAction, submitBookingAction, type PhotoCheck } from "./actions";

type Props = {
  signedIn: boolean;
  email: string;
  initialSlot: string | null;
  initialFramework: string | null;
  frameworks: { code: string; name: string }[];
  centers: Center[];
  slots: Slot[];
  fees: Record<string, number>;
  profile: { fullName: string; dob: string };
};

type Photo = { file: File; url: string } | null;

const age = (dob: string) => {
  if (!dob) return null;
  const d = new Date(dob);
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) a--;
  return a;
};

export function BookingWizard(p: Props) {
  const { t, locale } = useT();
  const pre = p.slots.find((s) => s.id === p.initialSlot) ?? null;
  const [step, setStep] = useState<1 | 2 | 3>(pre && p.signedIn ? 2 : 1);
  const [framework, setFramework] = useState(p.initialFramework ?? "");
  const [centerId, setCenterId] = useState(pre?.center_id ?? "");
  const [date, setDate] = useState(pre?.exam_date ?? "");
  const [slotId, setSlotId] = useState(pre?.id ?? "");

  const [fullName, setFullName] = useState(p.profile.fullName);
  const [dob, setDob] = useState(p.profile.dob);
  const [idNumber, setIdNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [guardian, setGuardian] = useState({ name: "", phone: "", relation: "", consent: false });
  const [consent, setConsent] = useState({ bio: false, id: false, rec: false, data: false, accuracy: false, privacy: false });
  const [portrait, setPortrait] = useState<Photo>(null);
  const [front, setFront] = useState<Photo>(null);
  const [back, setBack] = useState<Photo>(null);
  const [ocr, setOcr] = useState<{ busy: boolean; msg: string | null; ok: boolean }>({ busy: false, msg: null, ok: false });
  const [check, setCheck] = useState<(PhotoCheck & { busy?: boolean }) | null>(null);
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [state, dispatch, pending] = useActionState(submitBookingAction, undefined);

  const slot = p.slots.find((s) => s.id === slotId) ?? null;
  const center = p.centers.find((c) => c.id === centerId) ?? null;
  const centerSlots = useMemo(() => p.slots.filter((s) => s.center_id === centerId), [p.slots, centerId]);
  const dates = useMemo(() => [...new Set(centerSlots.map((s) => s.exam_date))].sort(), [centerSlots]);
  const shifts = centerSlots.filter((s) => s.exam_date === date);
  const minor = (age(dob) ?? 99) < 18;

  useEffect(() => {
    if (video.current && camera) { video.current.srcObject = camera; void video.current.play().catch(() => {}); }
    return () => camera?.getTracks().forEach((tr) => tr.stop());
  }, [camera]);

  // Compare portrait with the CCCD photo as soon as both exist.
  useEffect(() => {
    if (!portrait || !front) { setCheck(null); return; }
    let live = true;
    setCheck({ verdict: "unavailable", score: null, busy: true });
    const fd = new FormData();
    fd.set("portrait", portrait.file);
    fd.set("front", front.file);
    checkPhotosAction(fd).then((r) => live && setCheck(r)).catch(() => live && setCheck({ verdict: "unavailable", score: null }));
    return () => { live = false; };
  }, [portrait, front]);

  const setPhoto = async (f: File | undefined, set: (p: Photo) => void, maxSide: number) => {
    if (!f) return;
    const small = await compressImage(f, maxSide);
    set({ file: small, url: URL.createObjectURL(small) });
    return small;
  };

  const onFront = async (f: File | undefined) => {
    const small = await setPhoto(f, setFront, 1600);
    if (!small) return;
    setOcr({ busy: true, msg: null, ok: false });
    const fd = new FormData();
    fd.set("front", small);
    const r = await readCccdAction(fd).catch(() => ({ error: t("book.ocrUnavailable") }) as { error: string });
    if ("fields" in r && r.fields) {
      const f2 = r.fields;
      if (f2.full_name) setFullName(f2.full_name);
      if (f2.date_of_birth) setDob(f2.date_of_birth);
      if (f2.id_number) setIdNumber(f2.id_number);
      setOcr({ busy: false, ok: true, msg: t("book.ocrDone") });
    } else setOcr({ busy: false, ok: false, msg: r.error ?? t("book.ocrUnavailable") });
  };

  const shoot = async () => {
    if (!video.current) return;
    const jpeg = await captureJpeg(video.current, 1024, 0.88);
    if (!jpeg) return;
    const file = new File([jpeg], "portrait.jpg", { type: "image/jpeg" });
    setPortrait({ file, url: URL.createObjectURL(file) });
    setCamera(null);
  };

  const step1Done = Boolean(framework && slot);
  const phoneOk = /^(0|\+?84)[0-9]{8,10}$/.test(phone.replace(/[\s.]/g, ""));
  const idOk = /^(\d{9}|\d{12})$/.test(idNumber);
  const photoBlocking = check && !check.busy && ["mismatch", "no_face", "multi_face", "blurry"].includes(check.verdict);
  const step2Done = Boolean(fullName.trim() && dob && phoneOk && idOk && portrait && front && back && consent.bio && consent.id && consent.data
    && (!minor || (guardian.name && guardian.phone && guardian.consent)) && !photoBlocking && !check?.busy);

  const missing2 = [
    !front && t("book.m_front"), !back && t("book.m_back"), !fullName.trim() && t("book.m_name"), !dob && t("book.m_dob"),
    !idOk && t("book.m_id"), !phoneOk && t("book.m_phone"), !portrait && t("book.m_portrait"),
    !(consent.bio && consent.id && consent.data) && t("book.m_consent"),
    minor && !(guardian.name && guardian.phone && guardian.consent) && t("book.m_guardian"),
    photoBlocking && t("book.m_photo"),
  ].filter(Boolean) as string[];
  const fwName = (f: { code: string; name: string }) => (f.code === "F3" ? t("book.fwNameF3") : f.name);
  const fee = p.fees[framework] ?? EXAM_FEE_VND;
  const cText = center ? centerText(center.code, center.name, center.address, locale) : null;

  const submit = () => {
    if (!slot || !portrait || !front || !back) return;
    const fd = new FormData();
    fd.set("slot_id", slot.id);
    fd.set("framework", framework);
    fd.set("full_name", fullName.trim());
    fd.set("dob", dob);
    fd.set("national_id", idNumber);
    fd.set("phone", phone.replace(/[\s.]/g, ""));
    fd.set("portrait", portrait.file);
    fd.set("cccd_front", front.file);
    fd.set("cccd_back", back.file);
    for (const [k, v] of Object.entries({ c_bio: consent.bio, c_id: consent.id, c_rec: consent.rec, c_data: consent.data, c_accuracy: consent.accuracy, c_privacy: consent.privacy, guardian_consent: guardian.consent }))
      if (v) fd.set(k, "on");
    if (minor) { fd.set("guardian_name", guardian.name); fd.set("guardian_phone", guardian.phone); fd.set("guardian_relation", guardian.relation); }
    startTransition(() => dispatch(fd));
  };

  const next = `/dang-ky-thi?slot=${slotId}&f=${framework}`;
  const steps = [t("book.step1"), t("book.step2"), t("book.step3")];

  return (
    <div className="space-y-5">
      <ol className="grid grid-cols-3 gap-2 text-sm">
        {steps.map((s, i) => (
          <li key={s} className={`rounded-lg border px-3 py-2 ${step === i + 1 ? "border-[var(--brand)] bg-white font-semibold text-[var(--brand)]" : step > i + 1 ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-500"}`}>
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      {step === 1 && (
        <div className="space-y-5">
          <section className="card space-y-3">
            <h2 className="font-semibold">{t("book.chooseFramework")}</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {p.frameworks.map((f) => (
                <button type="button" key={f.code} onClick={() => setFramework(f.code)}
                  className={`rounded-lg border px-3 py-2 text-left text-sm ${framework === f.code ? "border-[var(--brand)] bg-blue-50" : "border-slate-200 hover:border-slate-400"}`}>
                  <span className="badge">{f.code}</span> <span className="font-medium">{fwName(f)}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{t(`book.fwHint${f.code}` as "book.fwHintF1")}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="card space-y-3">
            <h2 className="font-semibold">{t("book.chooseCenter")}</h2>
            <p className="text-sm text-slate-500">{t("book.venueOnly")}</p>
            {p.centers.length === 0 && <p className="text-sm text-slate-500">{t("book.noCenters")}</p>}
            <div className="grid gap-2 sm:grid-cols-2">
              {p.centers.map((c) => (
                <button type="button" key={c.id} onClick={() => { setCenterId(c.id); setDate(""); setSlotId(""); }}
                  className={`rounded-lg border px-3 py-2 text-left text-sm ${centerId === c.id ? "border-[var(--brand)] bg-blue-50" : "border-slate-200 hover:border-slate-400"}`}>
                  <div className="font-medium">{centerText(c.code, c.name, c.address, locale).name}</div>
                  <div className="text-slate-500">{centerText(c.code, c.name, c.address, locale).address}</div>
                </button>
              ))}
            </div>
          </section>

          {centerId && (
            <section className="card space-y-3">
              <h2 className="font-semibold">{t("book.chooseDate")}</h2>
              {dates.length === 0 ? <p className="text-sm text-slate-500">{t("book.noSlots")}</p> : (
                <>
                  <MonthCalendar dates={dates} value={date} locale={locale} onPick={(d) => { setDate(d); setSlotId(""); }}
                    prevLabel={t("book.prevMonth")} nextLabel={t("book.nextMonth")} />
                  <p className="text-xs text-slate-500">{t("book.calHint", { n: MIN_LEAD_DAYS })}</p>
                  {date && <p className="text-sm font-medium">{formatExamDate(date, locale)}</p>}
                </>
              )}
              {date && (
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {shifts.map((s) => (
                    <button type="button" key={s.id} onClick={() => setSlotId(s.id)}
                      className={`rounded-lg border px-3 py-2 text-left text-sm ${slotId === s.id ? "border-[var(--brand)] bg-blue-50" : "border-slate-200 hover:border-slate-400"}`}>
                      <div className="font-semibold">{s.start_time} – {s.end_time}</div>
                      <div className="text-xs text-slate-500">{shiftLabel(s.start_time, locale)} · {t("book.seatsLeft", { n: s.remaining })}</div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          <div className="flex justify-end">
            <div className="flex flex-col items-end gap-1">
              <button type="button" className="btn" disabled={!step1Done} onClick={() => setStep(2)}>{t("book.continue")}</button>
              {!step1Done && <p className="text-xs text-amber-700">{t(!framework ? "book.needFw" : !centerId ? "book.needCenter" : !date ? "book.needDate" : "book.needSlot")}</p>}
            </div>
          </div>
        </div>
      )}

      {step === 2 && !p.signedIn && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t("book.needAccount")}</h2>
          <p className="text-sm text-slate-600">{t("book.needAccountText")}</p>
          <div className="flex flex-wrap gap-3">
            <a className="btn" href={`/dang-ky?next=${encodeURIComponent(next)}`}>{t("book.createAccount")}</a>
            <a className="btn-ghost" href={`/dang-nhap?next=${encodeURIComponent(next)}`}>{t("book.haveAccount")}</a>
            <button type="button" className="btn-ghost" onClick={() => setStep(1)}>{t("common.back")}</button>
          </div>
        </section>
      )}

      {step === 2 && p.signedIn && (
        <div className="space-y-5">
          <section className="card space-y-3">
            <h2 className="font-semibold">{t("book.idTitle")}</h2>
            <p className="text-sm text-slate-500">{t("book.idHint")}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <DocPicker label={t("book.cccdFront")} photo={front} onPick={onFront} />
              <DocPicker label={t("book.cccdBack")} photo={back} onPick={(f) => void setPhoto(f, setBack, 1600)} />
            </div>
            {ocr.busy && <p className="text-sm text-slate-500">{t("book.ocrBusy")}</p>}
            {ocr.msg && <p className={`text-sm ${ocr.ok ? "text-emerald-700" : "text-amber-700"}`}>{ocr.msg}</p>}
          </section>

          <section className="card grid gap-4 sm:grid-cols-2">
            <h2 className="font-semibold sm:col-span-2">{t("book.infoTitle")}</h2>
            <label className="block text-sm sm:col-span-2">{t("book.fullName")} *
              <input className="input mt-1" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" required />
            </label>
            <label className="block text-sm">{t("book.dob")} *
              <input className="input mt-1" type="date" value={dob} onChange={(e) => setDob(e.target.value)} required />
            </label>
            <label className="block text-sm">{t("book.idNumber")} *
              <input className="input mt-1" inputMode="numeric" value={idNumber} onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, "").slice(0, 12))} autoComplete="off" />
              {idNumber && !idOk && <span className="text-xs text-red-600">{t("book.errors.BAD_NATIONAL_ID")}</span>}
            </label>
            <label className="block text-sm">{t("book.phone")} *
              <input className="input mt-1" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="09xx xxx xxx" />
              {phone && !phoneOk && <span className="text-xs text-red-600">{t("book.errors.BAD_PHONE")}</span>}
            </label>
            <label className="block text-sm">{t("book.email")}
              <input className="input mt-1 bg-slate-50" value={p.email} readOnly />
            </label>
            {minor && (
              <div className="space-y-3 rounded-lg bg-amber-50 p-3 sm:col-span-2">
                <p className="text-sm font-medium text-amber-900">{t("book.minorTitle")}</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input className="input" placeholder={t("book.guardianName")} value={guardian.name} onChange={(e) => setGuardian({ ...guardian, name: e.target.value })} />
                  <input className="input" placeholder={t("book.guardianRelation")} value={guardian.relation} onChange={(e) => setGuardian({ ...guardian, relation: e.target.value })} />
                  <input className="input" type="tel" placeholder={t("book.guardianPhone")} value={guardian.phone} onChange={(e) => setGuardian({ ...guardian, phone: e.target.value })} />
                </div>
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={guardian.consent} onChange={(e) => setGuardian({ ...guardian, consent: e.target.checked })} />{t("book.guardianConsent")}</label>
              </div>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="font-semibold">{t("book.portraitTitle")}</h2>
            <p className="text-sm text-slate-500">{t("book.portraitHint")}</p>
            <div className="flex flex-wrap items-start gap-4">
              <div className="aspect-[3/4] w-40 overflow-hidden rounded-lg bg-slate-100">
                {camera ? <video ref={video} muted playsInline className="h-full w-full -scale-x-100 object-cover" />
                  : portrait ? <img src={portrait.url} alt="" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="space-y-2">
                {camera ? <button type="button" className="btn" onClick={shoot}>{t("profile.takePhoto")}</button>
                  : <button type="button" className="btn-ghost" onClick={async () => { try { setCamera(await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, facingMode: "user" } })); } catch { setCamera(null); } }}>
                      {portrait ? t("profile.retake") : t("profile.takePhoto")}
                    </button>}
                <label className="block text-sm text-slate-600">{t("profile.upload")}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block text-sm" onChange={(e) => void setPhoto(e.target.files?.[0], setPortrait, 1024)} />
                </label>
                <PhotoCheckNote check={check} />
              </div>
            </div>
          </section>

          <section className="card space-y-3 text-sm">
            <h2 className="text-base font-semibold">{t("book.dataTitle")}</h2>
            <p className="text-slate-600">{t("book.dataLead")} <a className="text-[var(--brand)] underline" href="/cam-ket-du-lieu" target="_blank">{t("book.dataOpen")}</a></p>
            <Check checked={consent.data} onChange={(v) => setConsent({ ...consent, data: v })} label={t("book.consentData")} required />
            <Check checked={consent.bio} onChange={(v) => setConsent({ ...consent, bio: v })} label={t("profile.consentBio")} required />
            <Check checked={consent.id} onChange={(v) => setConsent({ ...consent, id: v })} label={t("book.consentId")} required />
            <Check checked={consent.rec} onChange={(v) => setConsent({ ...consent, rec: v })} label={t("profile.consentRec")} />
            <p className="text-xs text-slate-500">{t("book.privacyNote")}</p>
          </section>

          <div className="flex items-start justify-between gap-3">
            <button type="button" className="btn-ghost" onClick={() => setStep(1)}>{t("common.back")}</button>
            <div className="flex flex-col items-end gap-1">
              <button type="button" className="btn" disabled={!step2Done} onClick={() => setStep(3)}>{t("book.continue")}</button>
              {!step2Done && missing2.length > 0 && <p className="max-w-md text-right text-xs text-amber-700">{t("book.need2", { list: missing2.join(", ") })}</p>}
            </div>
          </div>
        </div>
      )}

      {step === 3 && slot && center && (
        <div className="space-y-5">
          <section className="card grid gap-6 sm:grid-cols-[1fr_auto]">
            <div className="space-y-1 text-sm">
              <h2 className="mb-2 font-semibold">{t("book.summary")}</h2>
              <Line k={t("book.fullName")} v={fullName} />
              <Line k={t("book.dob")} v={dob ? new Date(dob).toLocaleDateString(dateLocale(locale), { timeZone: "UTC" }) : ""} />
              <Line k={t("book.idNumber")} v={`••••••••${idNumber.slice(-4)}`} />
              <Line k={t("book.phone")} v={phone} />
              <Line k={t("book.email")} v={p.email} />
              <Line k={t("book.framework")} v={`${framework} · ${(() => { const f = p.frameworks.find((x) => x.code === framework); return f ? fwName(f) : ""; })()}`} />
              <Line k={t("book.date")} v={`${formatExamDate(slot.exam_date, locale)}, ${slot.start_time} – ${slot.end_time} (${shiftLabel(slot.start_time, locale)})`} />
              <Line k={t("book.place")} v={<>{cText?.name}<br /><span className="text-slate-500">{cText?.address}</span> · <a className="text-[var(--brand)] underline" target="_blank" href={mapsUrl(center.address, center.name)}>{t("book.map")}</a></>} />
              <Line k={t("book.fee")} v={<><b>{formatVnd(fee)}</b>{fee < EXAM_FEE_VND && <span className="text-emerald-700"> · {t("book.retakeApplied")}</span>}<br /><span className="text-slate-500">{t("book.feeCovers", { fee: formatVnd(fee) })} {t("book.refundPre")} <a className="underline" href={REFUND_POLICY_URL} target="_blank">{t("book.refundLink")}</a>.</span></>} />
            </div>
            {portrait && <img src={portrait.url} alt="" className="h-40 w-32 rounded-lg object-cover" />}
          </section>
          <section className="card space-y-3 text-sm">
            <Check checked={consent.accuracy} onChange={(v) => setConsent({ ...consent, accuracy: v })} label={t("book.consentAccuracy")} required />
            <Check checked={consent.privacy} onChange={(v) => setConsent({ ...consent, privacy: v })} label={t("book.consentPrivacy")} required />
            <p className="text-xs text-slate-500">
              {t("acct.termsPre")} <a className="underline" href="/dieu-khoan" target="_blank">{t("legal.termsTitle")}</a> {t("acct.and")} <a className="underline" href="/chinh-sach-bao-mat" target="_blank">{t("legal.privacyTitle")}</a>.
            </p>
            <p className="text-xs text-slate-500">{t("book.holdNote")}</p>
          </section>
          {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
          <div className="flex justify-between">
            <button type="button" className="btn-ghost" onClick={() => setStep(2)} disabled={pending}>{t("common.back")}</button>
            <div className="flex flex-col items-end gap-1">
              <button type="button" className="btn" disabled={pending || !consent.accuracy || !consent.privacy} onClick={submit}>
                {pending ? t("book.submitting") : t("book.submit")}
              </button>
              {!(consent.accuracy && consent.privacy) && <p className="text-xs text-amber-700">{t("book.need3")}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DocPicker({ label, photo, onPick }: { label: string; photo: Photo; onPick: (f: File | undefined) => void }) {
  return (
    <label className="block space-y-2 text-sm">
      <span className="font-medium">{label} *</span>
      <div className="aspect-[86/54] overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50">
        {photo && <img src={photo.url} alt="" className="h-full w-full object-cover" />}
      </div>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="block text-sm" onChange={(e) => onPick(e.target.files?.[0])} />
    </label>
  );
}

function PhotoCheckNote({ check }: { check: (PhotoCheck & { busy?: boolean }) | null }) {
  const { t } = useT();
  if (!check) return null;
  if (check.busy) return <p className="text-sm text-slate-500">{t("book.pcBusy")}</p>;
  const cls = check.verdict === "ok" ? "text-emerald-700" : check.verdict === "unavailable" ? "text-slate-500" : "text-red-600";
  const pct = check.score != null ? Math.round(check.score * 100) : null;
  return <p className={`max-w-xs text-sm ${cls}`}>{t(`book.pc.${check.verdict}`, { pct: pct ?? "" })}</p>;
}

function Check({ checked, onChange, label, required }: { checked: boolean; onChange: (v: boolean) => void; label: string; required?: boolean }) {
  return (
    <label className="flex items-start gap-2">
      <input type="checkbox" className="mt-1" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{required && " *"}</span>
    </label>
  );
}

function Line({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid grid-cols-[140px_1fr] gap-2"><span className="text-slate-500">{k}</span><span>{v}</span></div>;
}

/** Month grid; only dates that have open sessions are clickable. Weeks start on Monday. */
function MonthCalendar({ dates, value, locale, onPick, prevLabel, nextLabel }: {
  dates: string[]; value: string; locale: string; onPick: (d: string) => void; prevLabel: string; nextLabel: string;
}) {
  const open = useMemo(() => new Set(dates), [dates]);
  const months = useMemo(() => [...new Set(dates.map((d) => d.slice(0, 7)))].sort(), [dates]);
  const [mi, setMi] = useState(() => Math.max(0, months.indexOf((value || dates[0] || "").slice(0, 7))));
  const ym = months[Math.min(mi, months.length - 1)];
  if (!ym) return null;
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dl = dateLocale(locale);
  const title = first.toLocaleDateString(dl, { month: "long", year: "numeric", timeZone: "UTC" });
  const wd = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(dl, { weekday: "short", timeZone: "UTC" }));
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`)];
  return (
    <div className="max-w-sm rounded-lg border border-slate-200 p-3">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label={prevLabel} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-30" disabled={mi <= 0} onClick={() => setMi(mi - 1)}>‹</button>
        <span className="font-semibold capitalize">{title}</span>
        <button type="button" aria-label={nextLabel} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-30" disabled={mi >= months.length - 1} onClick={() => setMi(mi + 1)}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {wd.map((w) => <div key={w} className="py-1 font-medium text-slate-500">{w}</div>)}
        {cells.map((d, i) => d === null ? <div key={`b${i}`} /> : (
          <button type="button" key={d} disabled={!open.has(d)} onClick={() => onPick(d)}
            className={`relative rounded-md py-2 text-sm ${value === d ? "bg-[var(--brand)] font-semibold text-white" : open.has(d) ? "font-medium hover:bg-blue-50" : "text-slate-300"}`}>
            {Number(d.slice(8))}
            {open.has(d) && value !== d && <span className="absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-emerald-500" />}
          </button>
        ))}
      </div>
    </div>
  );
}
