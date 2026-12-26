"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { beginSetupAction, finishSetupAction, newCodesAction, removeFactorAction, revokeSessionAction } from "./actions";

type Setup = { id: string; qr: string; secret: string };

export function TwoStep({ on, left, factors }: { on: boolean; left: number; factors: { id: string; added: string }[] }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const begin = () => start(async () => {
    setError(null);
    const r = await beginSetupAction();
    if (r.error || !r.id) setError(r.error ?? t("mfa.tryAgain"));
    else setSetup({ id: r.id, qr: r.qr!, secret: r.secret! });
  });
  const regenerate = () => { if (window.confirm(t("mfa.newCodesConfirm"))) start(async () => { const r = await newCodesAction(); setError(r.error ?? null); setCodes(r.codes ?? null); }); };
  const remove = (id: string) => { if (window.confirm(t("mfa.offConfirm"))) start(async () => { const r = await removeFactorAction(id); setError(r.error ?? null); router.refresh(); }); };

  if (codes) return <Codes codes={codes} onDone={() => { setCodes(null); setSetup(null); router.refresh(); }} />;
  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{t("mfa.title")}</h2>
        <span className={`badge ${on ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(on ? "mfa.on" : "mfa.off")}</span>
      </div>
      <p className="text-sm text-slate-600">{t("mfa.lead")}</p>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {setup ? (
        <form className="space-y-4 text-sm" onSubmit={(e) => {
          e.preventDefault();
          const code = String(new FormData(e.currentTarget).get("code") ?? "");
          start(async () => { const r = await finishSetupAction(setup.id, code); setError(r.error ?? null); if (r.codes) setCodes(r.codes); });
        }}>
          <ol className="list-decimal space-y-4 pl-5">
            <li>{t("mfa.step1")}</li>
            <li>
              {t("mfa.step2")}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={setup.qr} alt={t("mfa.qrAlt")} width={200} height={200} className="mt-2 rounded-lg border border-slate-200" />
              <p className="mt-2 text-xs text-slate-500">{t("mfa.manual")} <code className="break-all font-mono text-sm text-slate-800">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code></p>
            </li>
            <li>
              <label>{t("mfa.step3")}
                <input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="input mt-2 block max-w-48 text-center font-mono text-xl tracking-[0.3em]" />
              </label>
            </li>
          </ol>
          <div className="flex gap-2"><button className="btn" disabled={pending}>{t("mfa.confirm")}</button>
            <button type="button" className="btn-ghost" onClick={() => { setSetup(null); setError(null); }}>{t("common.cancel")}</button></div>
        </form>
      ) : on ? (
        <div className="space-y-4 text-sm">
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {factors.map((f, n) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span>{t("mfa.phone", { n: n + 1 })} <span className="text-slate-500">· {f.added}</span></span>
                <button type="button" className="text-red-700 underline" disabled={pending} onClick={() => remove(f.id)}>{t("mfa.remove")}</button>
              </li>
            ))}
          </ul>
          <p className={left < 3 ? "text-amber-800" : "text-slate-600"}>{t("mfa.codesLeft", { n: left })}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" disabled={pending} onClick={begin}>{t("mfa.addPhone")}</button>
            <button type="button" className="btn-ghost" disabled={pending} onClick={regenerate}>{t("mfa.newCodes")}</button>
          </div>
        </div>
      ) : <button type="button" className="btn" disabled={pending} onClick={begin}>{t("mfa.turnOn")}</button>}
    </section>
  );
}

function Codes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useT();
  const [saved, setSaved] = useState(false);
  const text = `${t("mfa.fileTitle")}\n\n${codes.join("\n")}\n\n${t("mfa.codesLead")}\n`;
  return (
    <section className="card space-y-4 border-amber-300">
      <h2 className="text-lg font-semibold">{t("mfa.codesTitle")}</h2>
      <p className="text-sm text-slate-700">{t("mfa.codesLead")}</p>
      <ul className="grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-4 text-center font-mono sm:grid-cols-2">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
      <div className="flex flex-wrap gap-2">
        <a className="btn-ghost" download="AIVAC-ma-khoi-phuc.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}>{t("mfa.download")}</a>
        <button type="button" className="btn-ghost" onClick={() => window.print()}>{t("mfa.print")}</button>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={saved} onChange={(e) => setSaved(e.target.checked)} />{t("mfa.savedThem")}</label>
      <button type="button" className="btn" disabled={!saved} onClick={onDone}>{t("mfa.done")}</button>
    </section>
  );
}

type Device = { id: string; name: string; ip: string | null; since: string; last: string; current: boolean };

export function Devices({ list }: { list: Device[] }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const revoke = (id: string | null) => start(async () => { const r = await revokeSessionAction(id); setError(r.error ?? null); router.refresh(); });
  return (
    <section className="card space-y-4">
      <h2 className="text-lg font-semibold">{t("mfa.devices")}</h2>
      <p className="text-sm text-slate-600">{t("mfa.devicesLead")}</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <ul className="divide-y divide-slate-100 text-sm">
        {list.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <p className="font-medium">{d.name} {d.current && <span className="badge !bg-emerald-100 !text-emerald-800">{t("mfa.thisDevice")}</span>}</p>
              <p className="text-xs text-slate-500">{t("mfa.since", { date: d.since })} · {t("mfa.lastSeen", { date: d.last })}{d.ip ? ` · IP ${d.ip}` : ""}</p>
            </div>
            {!d.current && <button type="button" className="btn-ghost !px-3 !py-1" disabled={pending} onClick={() => revoke(d.id)}>{t("mfa.signOutDevice")}</button>}
          </li>
        ))}
      </ul>
      {list.length > 1 && <button type="button" className="btn-ghost" disabled={pending} onClick={() => revoke(null)}>{t("mfa.signOutOthers")}</button>}
    </section>
  );
}
