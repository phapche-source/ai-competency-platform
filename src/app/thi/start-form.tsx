"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { SlowNote } from "@/components/slow-note";
import { startAction } from "./actions";

type Pop = { code: string; main: string; sub: string };

export function StartForm({ populations }: { populations: Pop[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(startAction, undefined);
  return (
    <form action={action} className="space-y-5">
      <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">{t("exam.choosePopulation")}</legend>
        {populations.map((p) => (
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
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="agree" className="mt-1" required />
        <span>{t("exam.agree")}</span>
      </label>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? t("exam.preparing") : t("exam.start")}</button>
      <SlowNote active={pending}>{t("room.queue")}</SlowNote>
    </form>
  );
}
