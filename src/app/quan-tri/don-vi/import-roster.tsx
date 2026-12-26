"use client";
import { useActionState, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { EXAM_FEE_VND, formatVnd } from "@/lib/booking/types";
import { confirmAction, previewAction, saveOrgAction } from "./actions";
import { PROGRAM, type Confirmed, type Preview } from "./shared";

export function OrgForm({ open }: { open: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveOrgAction, undefined);
  return (
    <details className="card" open={open}>
      <summary className="cursor-pointer font-semibold">{t("ops.orgNew")}</summary>
      <form action={action} className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <label>{t("ops.orgCode")}<input name="code" required maxLength={40} className="input mt-1" /></label>
        <label>{t("ops.orgName")}<input name="name" required maxLength={200} className="input mt-1" /></label>
        <label>{t("ops.orgEmail")}<input name="email" type="email" required className="input mt-1" /></label>
        <label>{t("ops.orgPhone")}<input name="phone" className="input mt-1" /></label>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button className="btn" disabled={pending}>{pending ? t("ops.working") : t("ops.orgSave")}</button>
          {state?.error && <span className="text-red-700">{state.error}</span>}
          {state?.ok && <span className="text-emerald-700">{state.ok}</span>}
        </div>
      </form>
    </details>
  );
}

const STATUS = {
  VALID: ["ops.stValid", "text-emerald-700"], ERROR: ["ops.stError", "text-red-700"], DUPLICATE: ["ops.stDup", "text-amber-700"],
} as const;

type Option = { id: string; label: string };

/** Staff pick an organisation and send a file; a school (cohorts given) sends one of its classes or a file. */
export function ImportRoster({ orgs, cohorts, cohort, slots, preview: check = previewAction, confirm: book = confirmAction, template = "/quan-tri/don-vi/mau" }: {
  orgs?: Option[]; cohorts?: Option[]; cohort?: string; slots: (Option & { remaining: number })[];
  preview?: typeof previewAction; confirm?: typeof confirmAction; template?: string;
}) {
  const { t } = useT();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [slotId, setSlotId] = useState("");
  const [cohortId, setCohortId] = useState(cohort ?? "");
  const [done, setDone] = useState<Confirmed | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const remaining = slots.find((s) => s.id === slotId)?.remaining ?? 0;
  const reset = () => { setPreview(null); setDone(null); setErr(null); };
  const reason = (code: string) => { const k = `ops.e.${code}` as MessageKey; const v = t(k); return v === k ? code : v; };

  return (
    <>
      {/* Any change after a check clears the result, so what is confirmed is always what is on screen. */}
      <form className="card grid gap-4 text-sm sm:grid-cols-2" onChange={reset}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          reset();
          start(async () => {
            const r = await check(fd);
            if (r.error) setErr(r.error); else setPreview(r.preview ?? null);
          });
        }}>
        {orgs && <label>{t("ops.org")}
          <select name="org" required defaultValue="" className="input mt-1"><option value="" disabled>{t("ops.orgPick")}</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
        </label>}
        {cohorts && <label>{t("pt.rgSource")}
          <select name="cohort" value={cohortId} onChange={(e) => setCohortId(e.target.value)} className="input mt-1"><option value="">{t("pt.rgFile")}</option>{cohorts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
          <input type="hidden" name="cohort_name" value={cohorts.find((c) => c.id === cohortId)?.label ?? ""} />
        </label>}
        <label>{t("ops.framework")}
          <select name="framework" required defaultValue="F1" className="input mt-1">{Object.keys(PROGRAM).map((f) => <option key={f}>{f}</option>)}</select>
        </label>
        <label className="sm:col-span-2">{t("ops.slot")}
          <select name="slot" required value={slotId} onChange={(e) => setSlotId(e.target.value)} className="input mt-1"><option value="" disabled>{t("ops.slotPick")}</option>{slots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
        </label>
        {!cohortId && <>
          <label className="sm:col-span-2">{t("ops.file")}<input name="file" type="file" accept=".xlsx" required className="input mt-1" /></label>
          <p className="text-xs text-slate-500 sm:col-span-2">{t("ops.templateNote")} <a className="text-[var(--brand)] underline" href={template}>{t("ops.template")}</a></p>
        </>}
        {cohorts && <p className="text-xs text-slate-500 sm:col-span-2">{t("pt.rgConsentNote")}</p>}
        <p className="text-xs text-slate-500 sm:col-span-2">{t("ops.feeNote", { fee: formatVnd(EXAM_FEE_VND) })}</p>
        <div className="sm:col-span-2"><button className="btn" disabled={pending}>{pending ? t("ops.working") : t("ops.check")}</button></div>
      </form>

      {err && <p className="card text-sm text-red-700">{err}</p>}
      {done && <p className="card text-sm text-emerald-800">{t("ops.done", { created: done.created, failed: done.failed, code: done.batch_code, fee: formatVnd(done.amount_vnd) })}</p>}

      {preview && (
        <section className="card space-y-3 text-sm">
          <p className="font-semibold">{t("ops.counts", { total: preview.total, valid: preview.valid, error: preview.error, dup: preview.duplicate })}</p>
          {preview.valid > remaining && <p className="text-amber-800">{t("ops.capacity", { n: remaining })}</p>}
          <div className="max-h-96 overflow-auto">
            <table className="tbl">
              <thead><tr><th>{t("ops.row")}</th><th>{t("ops.name")}</th><th>Email</th><th>{t("ops.orgPhone")}</th><th>{t("ops.dob")}</th><th>{t("ops.state")}</th></tr></thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row_number}>
                    <td>{r.row_number}</td><td>{r.full_name ?? "—"}</td><td>{r.email ?? "—"}</td><td>{r.phone ?? "—"}</td>
                    <td>{r.date_of_birth?.split("-").reverse().join("/") ?? "—"}</td>
                    <td className={STATUS[r.validation_status][1]}>{t(STATUS[r.validation_status][0])}{r.error_codes?.length ? `: ${r.error_codes.map(reason).join(", ")}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!done && preview.valid > 0 && (
            <button type="button" className="btn" disabled={pending} onClick={() => {
              if (!window.confirm(t("ops.confirmAsk", { n: preview.valid, fee: formatVnd(preview.valid * EXAM_FEE_VND) }))) return;
              start(async () => {
                const r = await book(preview.batch_id);
                if (r.error) setErr(r.error); else { setErr(null); setDone(r.done ?? null); }
              });
            }}>{pending ? t("ops.working") : t("ops.confirm", { n: preview.valid })}</button>
          )}
        </section>
      )}
    </>
  );
}
