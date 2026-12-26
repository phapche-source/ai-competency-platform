"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { SlowNote } from "@/components/slow-note";
import type { OfficialExam, TrialRound } from "@/lib/exam/theory";
import { startAction } from "./actions";

type Pop = { code: string; main: string; sub: string };
const vnDate = (d: string) => d.split("-").reverse().join("/");

function Failure({ error }: { error?: string }) {
  return error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null;
}

/** One official booking: where and when, and the start button once everything is in order. */
export function OfficialCard({ exam, name }: { exam: OfficialExam; name: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(startAction, undefined);
  const open = !exam.reason || exam.session_id;
  return (
    <form action={action} className="card space-y-3 !border-[var(--brand)]/40">
      <input type="hidden" name="mode" value="OFFICIAL" />
      <input type="hidden" name="population" value={exam.population} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge">{exam.population}</span>
        <span className="font-semibold">{name}</span>
        <span className={`badge ml-auto ${open ? "!bg-emerald-100 !text-emerald-800" : "!bg-amber-100 !text-amber-800"}`}>{t(open ? "gate.ready" : "gate.notYet")}</span>
      </div>
      <p className="text-sm text-slate-600">{vnDate(exam.exam_date)} · {exam.start_time}–{exam.end_time} · {exam.center_name} · <span className="font-mono">{exam.candidate_code}</span></p>
      {open ? (
        <>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" className="mt-1" required /><span>{t("gate.agree")}</span></label>
          <Failure error={state?.error} />
          <button className="btn" disabled={pending}>{pending ? t("exam.preparing") : t(exam.session_id ? "gate.continueOfficial" : "gate.startOfficial")}</button>
          <SlowNote active={pending}>{t("room.queue")}</SlowNote>
        </>
      ) : <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t(`exam.errors.${exam.reason}` as MessageKey)}</p>}
      <p className="text-sm"><Link className="text-[var(--brand)] underline" href={`/dang-ky-thi/${exam.booking_code}`}>{t("gate.ticket")}</Link></p>
    </form>
  );
}

/** Practice exam: group, round, access code and guardian where needed. */
export function TrialForm({ populations, rounds, askGuardian }: { populations: Pop[]; rounds: TrialRound[]; askGuardian: boolean }) {
  const { t, locale } = useT();
  const [state, action, pending] = useActionState(startAction, undefined);
  const [code, setCode] = useState(rounds[0].code);
  const round = rounds.find((r) => r.code === code) ?? rounds[0];
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="mode" value="TRIAL" />
      {rounds.length > 1 ? (
        <label className="block max-w-xl text-sm font-semibold">{t("gate.round")}
          <select name="round" value={round.code} onChange={(e) => setCode(e.target.value)} className="input mt-1 font-normal">
            {rounds.map((r) => <option key={r.code} value={r.code}>{r.title}{r.closes_at ? ` (${t("gate.closes", { time: new Date(r.closes_at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) })})` : ""}</option>)}
          </select>
        </label>
      ) : <input type="hidden" name="round" value={round.code} />}
      <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">{t("exam.choosePopulation")}</legend>
        {populations.filter((p) => round.populations.includes(p.code)).map((p) => (
          <label key={p.code} className="card flex cursor-pointer gap-3 has-[:checked]:border-[var(--brand)] has-[:checked]:bg-[var(--brand-soft)]">
            <input type="radio" name="population" value={p.code} className="mt-1" required />
            <span>
              <span className="badge">{p.code}</span>
              <span className="mt-1 block font-medium">{p.main}</span>
              <span className="block text-xs text-slate-500">{p.sub}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {round.needs_code && (
        <label className="block max-w-sm text-sm font-semibold">{t("gate.accessCode")}
          <input name="access_code" className="input mt-1 font-normal" required autoComplete="off" />
          <span className="mt-1 block text-xs font-normal text-slate-500">{t("gate.accessCodeHint")}</span>
        </label>
      )}
      {askGuardian && round.needs_guardian && (
        <fieldset className="card space-y-3">
          <legend className="sr-only">{t("gate.guardianTitle")}</legend>
          <p className="font-semibold">{t("gate.guardianTitle")}</p>
          <p className="text-sm text-slate-600">{t("gate.guardianLead")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <input name="guardian_name" className="input" placeholder={t("book.guardianName")} aria-label={t("book.guardianName")} required />
            <input name="guardian_relation" className="input" placeholder={t("book.guardianRelation")} aria-label={t("book.guardianRelation")} required />
            <input name="guardian_phone" type="tel" className="input" placeholder={t("book.guardianPhone")} aria-label={t("book.guardianPhone")} required />
          </div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="guardian_consent" className="mt-1" required /><span>{t("book.guardianConsent")}</span></label>
        </fieldset>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="agree" className="mt-1" required />
        <span>{t("exam.agree")}</span>
      </label>
      <Failure error={state?.error} />
      <button className="btn" disabled={pending}>{pending ? t("exam.preparing") : t("gate.startTrial")}</button>
      <SlowNote active={pending}>{t("room.queue")}</SlowNote>
    </form>
  );
}
