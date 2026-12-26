"use client";
import { useMemo, useState } from "react";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Modal } from "@/app/quan-tri/modal";
import { useT } from "@/i18n/client";
import { revokeGuardianAction, submitGuardianAction } from "./actions";

export type Pupil = {
  id: string; candidate_code: string; full_name: string; dob: string | null; grade: string | null; exam_date: string; guardian_name: string | null; relation: string | null;
  phone: string | null; paper_ref: string | null; file_path: string | null; ok: boolean;
};

/** Pupils under 18 of one school; the school ticks those whose signed forms it holds and records them together. */
export function GuardianRoster({ org, rows }: { org: string; rows: Pupil[] }) {
  const { t } = useT();
  const grades = useMemo(() => [...new Set(rows.map((r) => r.grade ?? ""))].sort(), [rows]);
  const [grade, setGrade] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const shown = rows.filter((r) => grade === null || (r.grade ?? "") === grade);
  const relations = [t("gc.father"), t("gc.mother"), t("gc.other")];
  const pick = (id: string, on: boolean) => setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label>{t("gc.grade")}
          <select className="input mt-1" value={grade ?? "*"} onChange={(e) => { setGrade(e.target.value === "*" ? null : e.target.value); setPicked(new Set()); }}>
            <option value="*">{t("gc.all")}</option>{grades.map((g) => <option key={g} value={g}>{g || "–"}</option>)}
          </select>
        </label>
        <button type="button" className="btn-ghost" onClick={() => setPicked(new Set(shown.filter((r) => !r.ok).map((r) => r.id)))}>{t("gc.pickAll")}</button>
        <p className="text-slate-600">{t("gc.done", { n: shown.filter((r) => r.ok).length, all: shown.length })}</p>
      </div>
      <ActionForm action={submitGuardianAction} submit={t("gc.submit")} disabled={!picked.size} onDone={() => setPicked(new Set())} className="space-y-4">
        <input type="hidden" name="org" value={org} />
        <div className="card overflow-x-auto p-0 sm:p-0">
          <table className="tbl">
            <thead><tr><th /><th>{t("gc.pupil")}</th><th>{t("gc.grade")}</th><th>{t("gc.guardian")}</th><th>{t("gc.relation")}</th><th>{t("gc.phone")}</th><th>{t("gc.agrees")}</th><th>{t("gc.state")}</th></tr></thead>
            <tbody>{shown.map((r) => {
              const on = picked.has(r.id);
              return (
                <tr key={r.id}>
                  <td><input type="checkbox" name="pupil" value={r.id} checked={on} onChange={(e) => pick(r.id, e.target.checked)} aria-label={r.full_name} /></td>
                  <td><b>{r.full_name}</b><div className="text-xs text-slate-500">{r.candidate_code}{r.dob && ` · ${r.dob.split("-").reverse().join("/")}`}</div></td>
                  <td>{r.grade ?? "–"}</td>
                  {on ? (<>
                    <td><input name={`name_${r.id}`} required defaultValue={r.guardian_name ?? ""} className="input min-w-40" aria-label={`${t("gc.guardian")}: ${r.full_name}`} /></td>
                    <td><select name={`rel_${r.id}`} defaultValue={r.relation ?? relations[0]} className="input min-w-28" aria-label={`${t("gc.relation")}: ${r.full_name}`}>{[...new Set([...relations, ...(r.relation ? [r.relation] : [])])].map((x) => <option key={x}>{x}</option>)}</select></td>
                    <td><input name={`tel_${r.id}`} required inputMode="tel" defaultValue={r.phone ?? ""} className="input min-w-32" aria-label={`${t("gc.phone")}: ${r.full_name}`} /></td>
                    <td className="text-center"><input type="checkbox" name={`yes_${r.id}`} required aria-label={`${t("gc.agrees")}: ${r.full_name}`} /></td>
                  </>) : (<><td>{r.guardian_name ?? "–"}</td><td>{r.relation ?? "–"}</td><td>{r.phone ?? "–"}</td><td /></>)}
                  <td><span className={`badge ${r.ok ? "!bg-emerald-100 !text-emerald-800" : "!bg-amber-100 !text-amber-800"}`}>{t(r.ok ? "gc.ok" : "gc.missing")}</span>
                    {r.paper_ref && <div className="text-xs text-slate-500">{r.paper_ref}</div>}
                    {r.file_path && <a className="block text-xs text-[var(--brand)] underline" href={`/api/giay-dong-y?f=${encodeURIComponent(r.file_path)}`} target="_blank" rel="noreferrer">{t("gc.view")}</a>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        {picked.size > 0 && (
          <div className="card grid gap-3 text-sm sm:grid-cols-2">
            <p className="font-semibold sm:col-span-2">{t("gc.selected", { n: picked.size })}</p>
            <label>{t("gc.paper")}<input name="paper" maxLength={200} className="input mt-1" /></label>
            <label>{t("gc.file")}<input name="file" type="file" accept="application/pdf,image/jpeg,image/png" className="input mt-1" /></label>
            <label className="flex items-start gap-2 sm:col-span-2"><input type="checkbox" required className="mt-1" />{t("gc.sure")}</label>
          </div>
        )}
      </ActionForm>
      {shown.some((r) => r.ok) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {shown.filter((r) => r.ok).map((r) => (
            <span key={r.id}>{r.full_name}: <Modal label={t("gc.revoke")} title={t("gc.revokeTitle", { name: r.full_name })} danger>
              <ActionForm action={revokeGuardianAction} submit={t("gc.revoke")}><input type="hidden" name="id" value={r.id} /><label className="block">{t("gc.reason")}<input name="reason" required minLength={5} className="input mt-1" /></label></ActionForm>
            </Modal></span>
          ))}
        </div>
      )}
    </div>
  );
}
