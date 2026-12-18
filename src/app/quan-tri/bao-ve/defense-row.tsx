"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { setDefenseAction } from "./actions";

const local = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function DefenseForm({ sessionId, seq, scheduledAt, preferredAt, meetingUrl, status }: {
  sessionId: string; seq: number; scheduledAt: string | null; preferredAt: string | null; meetingUrl: string | null; status: string | null;
}) {
  const { t } = useT();
  const [when, setWhen] = useState(local(scheduledAt ?? preferredAt));
  const [url, setUrl] = useState(meetingUrl ?? "");
  const [st, setSt] = useState(status && status !== "requested" ? status : "scheduled");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-end gap-2 text-xs">
      <label>{t("adm.dfTime")}<input type="datetime-local" className="input mt-1" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
      <label className="min-w-56 flex-1">{t("adm.dfUrl")}<input className="input mt-1" placeholder="https://meet…" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
      <label>{t("adm.status")}
        <select className="input mt-1" value={st} onChange={(e) => setSt(e.target.value)}>
          {["scheduled", "held", "no_show"].map((s) => <option key={s} value={s}>{t(`adm.dfSt.${s as "scheduled"}`)}</option>)}
        </select>
      </label>
      <button className="btn !py-2" disabled={pending} onClick={() => start(async () => {
        const r = await setDefenseAction(sessionId, seq, when ? new Date(when).toISOString() : "", url, st);
        setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: t("adm.dfSaved") });
      })}>{pending ? t("adm.rtSaving") : t("adm.dfSave")}</button>
      {msg && <span className={msg.ok ? "text-emerald-700" : "text-red-700"}>{msg.text}</span>}
    </div>
  );
}
