"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Check } from "@/lib/review/stages";
import { useT } from "@/i18n/client";
import { reviewAction } from "../actions";

type Target = { to: string; label: string; role: string; allowed: boolean };
type Decision = "PASS" | "PASS_WITH_NOTES" | "REQUIRE_CHANGES";

export function ReviewForm(p: {
  code: string; version: number; revision: number; status: string;
  reviewType: string | null; checks: Check[]; targets: Target[]; recommended: string | null;
}) {
  const router = useRouter();
  const { t } = useT();
  const [checks, setChecks] = useState<Record<string, boolean>>(() => Object.fromEntries(p.checks.map((c) => [c.key, false])));
  const [decision, setDecision] = useState<Decision>("PASS");
  const [note, setNote] = useState("");
  const back = p.targets.find((x) => x.to === "DRAFT" || x.to === "REVISION");
  const forward = p.targets.filter((x) => x.to !== "DRAFT" && x.to !== "REVISION");
  const [target, setTarget] = useState<string>(
    forward.find((x) => x.to === p.recommended && x.allowed)?.to ?? forward.find((x) => x.allowed)?.to ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (!p.targets.length && !p.reviewType) return <p className="card text-sm text-slate-500">{t("adm.rfNone")}</p>;
  const allChecked = p.checks.every((c) => checks[c.key]);
  const chosenTarget = decision === "REQUIRE_CHANGES" ? back?.to ?? null : target || null;
  const canAct = decision === "REQUIRE_CHANGES" ? Boolean(back?.allowed || p.reviewType) : Boolean(p.targets.find((x) => x.to === target)?.allowed || (!target && p.reviewType));

  return (
    <section className="card space-y-4">
      <h2 className="font-semibold">{t("adm.rfTitle")}</h2>
      {p.checks.length > 0 && (
        <fieldset className="grid gap-2 sm:grid-cols-2">
          {p.checks.map((c) => (
            <label key={c.key} className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={checks[c.key]} onChange={(e) => setChecks({ ...checks, [c.key]: e.target.checked })} className="mt-1" />
              {c.label}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2">
        {([["PASS", t("adm.rfPass")], ["PASS_WITH_NOTES", t("adm.rfPassNotes")], ["REQUIRE_CHANGES", t("adm.rfChanges")]] as const).map(([d, l]) => (
          <button key={d} type="button" onClick={() => setDecision(d)}
            className={`rounded-lg border px-3 py-1.5 text-sm ${decision === d ? (d === "REQUIRE_CHANGES" ? "border-red-500 bg-red-50 text-red-700" : "border-[var(--brand)] bg-[var(--brand-soft)]") : "border-slate-300"}`}>{l}</button>
        ))}
      </div>
      {decision !== "REQUIRE_CHANGES" && forward.length > 0 && (
        <label className="block text-sm">{t("adm.rfMoveTo")}
          <select className="input mt-1" value={target} onChange={(e) => setTarget(e.target.value)}>
            {forward.map((x) => <option key={x.to} value={x.to} disabled={!x.allowed}>{x.label}{x.allowed ? "" : t("adm.rfNeedRole", { role: x.role })}{x.to === p.recommended ? t("adm.rfRecommended") : ""}</option>)}
          </select>
        </label>
      )}
      <textarea className="input min-h-24" placeholder={decision === "REQUIRE_CHANGES" ? t("adm.rfNoteRequired") : t("adm.rfNoteOptional")} value={note} onChange={(e) => setNote(e.target.value)} />
      {decision === "PASS" && p.checks.length > 0 && !allChecked && <p className="text-xs text-amber-700">{t("adm.rfAllChecks")}</p>}
      {msg && <p className={`rounded px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
      <button className="btn" disabled={pending || !canAct || (decision === "PASS" && p.checks.length > 0 && !allChecked)}
        onClick={() => start(async () => {
          const r = await reviewAction({ code: p.code, version: p.version, revision: p.revision, reviewType: p.reviewType, decision, checks, note, target: chosenTarget });
          if ("error" in r && r.error) setMsg({ ok: false, text: r.error });
          else { setMsg({ ok: true, text: t("adm.rfSaved") }); router.refresh(); }
        })}>{pending ? t("adm.rfSaving") : t("adm.rfSave")}</button>
    </section>
  );
}
