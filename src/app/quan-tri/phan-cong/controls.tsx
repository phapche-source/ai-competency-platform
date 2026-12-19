"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { assignOneAction, assignPendingAction, registerRaterAction, setRaterActiveAction } from "./actions";

type Res = { error?: string; ok?: boolean; data?: unknown };
const errOf = (r: Res) => ("error" in r && r.error ? r.error : null);

export function RegisterRater() {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [type, setType] = useState("DOUBLE");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r: Res = await registerRaterAction(email, type);
        const err = errOf(r);
        if (err) { setMsg(err); return; }
        const d = r.data as { rater_code?: string; created?: boolean } | null;
        setMsg(t(d?.created === false ? "rp.regExists" : "rp.regDone", { code: d?.rater_code ?? "" }));
        setEmail("");
      });
    }}>
      <label className="text-sm">{t("rp.email")}
        <input className="input mt-1 block w-72" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ten@donvi.vn" />
      </label>
      <label className="text-sm">{t("rp.type")}
        <select className="input mt-1 block" value={type} onChange={(e) => setType(e.target.value)}>
          {["DOUBLE", "SINGLE", "BLIND", "ADJUDICATOR", "MODERATOR", "EXAMINER", "PANEL"].map((x) => <option key={x} value={x}>{t(`rp.type_${x}` as MessageKey)}</option>)}
        </select>
      </label>
      <button className="btn" disabled={pending}>{pending ? t("rp.working") : t("rp.register")}</button>
      {msg && <p className="w-full text-sm text-slate-700">{msg}</p>}
    </form>
  );
}

export function ActiveToggle({ raterId, active }: { raterId: string; active: boolean }) {
  const { t } = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-col gap-1">
      <button className="btn-ghost !px-3 !py-1 text-xs" disabled={pending}
        onClick={() => start(async () => setMsg(errOf(await setRaterActiveAction(raterId, !active))))}>
        {active ? t("rp.deactivate") : t("rp.activate")}
      </button>
      {msg && <span className="text-xs text-red-700">{msg}</span>}
    </span>
  );
}

export function AutoAssign() {
  const { t } = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button className="btn" disabled={pending} onClick={() => start(async () => {
        const r: Res = await assignPendingAction();
        const err = errOf(r);
        if (err) { setMsg(err); return; }
        const d = r.data as { assigned?: number; still_missing?: number } | null;
        setMsg(t("rp.autoDone", { n: d?.assigned ?? 0, m: d?.still_missing ?? 0 }));
      })}>{pending ? t("rp.working") : t("rp.auto")}</button>
      {msg && <span className="text-sm text-slate-700">{msg}</span>}
    </span>
  );
}

export function AssignOne({ evidenceId, pass, raters }: { evidenceId: string; pass: number; raters: { id: string; label: string }[] }) {
  const { t } = useT();
  const [rater, setRater] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!raters.length) return <span className="text-xs text-amber-700">{t("rp.noRaters")}</span>;
  return (
    <span className="inline-flex flex-col gap-1">
      <span className="inline-flex gap-1">
        <select className="input !py-1 text-xs" value={rater} onChange={(e) => setRater(e.target.value)} aria-label={t("rp.pickRater")}>
          <option value="">{t("rp.pickRater")}</option>
          {raters.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        <button className="btn !px-2 !py-1 text-xs" disabled={!rater || pending}
          onClick={() => start(async () => setMsg(errOf(await assignOneAction(evidenceId, rater, pass)) ?? t("rp.assigned")))}>
          {t("rp.assign")}
        </button>
      </span>
      {msg && <span className="text-xs text-slate-600">{msg}</span>}
    </span>
  );
}
