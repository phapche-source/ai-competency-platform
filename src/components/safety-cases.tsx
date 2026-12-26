import { ActionForm } from "@/app/quan-tri/action-form";
import { school } from "@/app/truong-hoc/school";
import { getT } from "@/i18n/server";
import { vnTime } from "@/lib/ops/dates";
import type { SafetyCase } from "@/lib/ops/school";

const KINDS = ["DISTRESS", "HEALTH", "CONTACT", "CONTENT", "PRIVACY", "OTHER"] as const;

/** Report form of a child-safety incident; `pupils` for a school, exam code for exam staff. */
export async function SafetyReport({ pupils }: { pupils?: { id: string; name: string }[] }) {
  const { t } = await getT();
  return (
    <details className="card"><summary className="cursor-pointer font-semibold">{t("sc.newCase")}</summary>
      <ActionForm action={school.bind(null, "safetyReport")} submit={t("sc.send")} className="mt-3 space-y-3">
        <label className="block">{t("sc.kind")}<select name="kind" className="input mt-1">{KINDS.map((k) => <option key={k} value={k}>{t(`sc.k.${k}`)}</option>)}</select></label>
        {pupils ? <label className="block">{t("sc.which")}<select name="pupil" defaultValue="" className="input mt-1"><option value="">{t("sc.nobody")}</option>{pupils.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          : <label className="block">{t("sc.exam")}<input name="exam" maxLength={60} className="input mt-1" /></label>}
        <label className="block">{t("sc.describe")}<textarea name="text" required minLength={20} maxLength={8000} className="input mt-1 min-h-24" /></label>
        <label className="flex gap-2"><input type="checkbox" name="urgent" value="1" />{t("sc.urgent")}</label>
      </ActionForm>
    </details>
  );
}

export async function SafetyCases({ rows, manage }: { rows: SafetyCase[]; manage: boolean }) {
  const { t, locale } = await getT();
  if (!rows.length) return <p className="card text-slate-500">{t("wk.none")}</p>;
  return (
    <div className="space-y-3">
      {rows.map((c) => {
        const actions = [...(c.paused ? ["RESUME"] as const : c.exam ? ["PAUSE"] as const : []), "NOTE", "REFER", "CLOSE"] as const;
        return (
          <section key={c.id} className={`card space-y-2 ${c.urgent && c.status !== "CLOSED" ? "!border-red-300" : ""}`}>
            <p><span className="badge">{t(`sc.cs.${c.status}`)}</span> {c.urgent && <span className="badge !bg-red-100 !text-red-800">{t("sc.urgent")}</span>} <b>{c.code}</b> · {t(`sc.k.${c.kind}`)}{c.pupil && ` · ${c.pupil}`}{c.exam && ` · ${c.exam}`}{c.org && ` · ${c.org}`}</p>
            <p className="whitespace-pre-line">{c.description}</p>
            {c.contact && <p>{t("sc.contact")}: <b>{c.contact.name}</b> · <a className="underline" href={`tel:${c.contact.phone}`}>{c.contact.phone}</a></p>}
            {c.paused && <p className="font-semibold text-amber-800">{t("sc.paused", { at: vnTime(locale, c.paused) })}</p>}
            <ol className="space-y-1 text-xs text-slate-600">{c.log.map((l, i) => <li key={i}>{vnTime(locale, l.at)} · {l.by} · <b>{t(`sc.a.${l.action}`)}</b> {l.note}</li>)}</ol>
            {manage && c.status !== "CLOSED" && (
              <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("sc.act")}</summary>
                <ActionForm action={school.bind(null, "safetyAct")} submit={t("wk.save")} className="mt-2 space-y-3">
                  <input type="hidden" name="id" value={c.id} />
                  <select name="action" className="input" aria-label={t("sc.act")}>{actions.map((a) => <option key={a} value={a}>{t(`sc.a.${a}`)}</option>)}</select>
                  <textarea name="note" required minLength={10} maxLength={4000} className="input min-h-16" aria-label={t("sc.actNote")} placeholder={t("sc.actNote")} />
                  {c.exam && <p className="text-xs text-slate-500">{t("sc.pauseHint")}</p>}
                </ActionForm>
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}
