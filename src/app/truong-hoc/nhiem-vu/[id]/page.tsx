import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/app/quan-tri/action-form";
import { getT } from "@/i18n/server";
import { vnDate } from "@/lib/ops/dates";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { school } from "../../school";

type Marks = Record<string, string> | null;
type Work = {
  id: string; pupil: string; code: string; class: string | null; stage: string; status: "ASSIGNED" | "RECORDED" | "MARKED" | "DISAGREED" | "FINAL"; group_name: string | null; support: 0 | 1 | 2 | 3 | null; adult_who: string | null;
  group_product: string | null; pupil_part: string | null; adult_part: string | null; i_marked: boolean; first_by: string | null; second_by: string | null; marks1: Marks; note1: string | null; marks2: Marks; note2: string | null; final: Marks; final_note: string | null;
};
type Data = { task: { title: string; instructions: string; domains: string[]; is_group: boolean; ai_rule: string; supervision: "LED"; due_on: string | null; status: string; teacher: string }; mine: boolean; admin: boolean; work: Work[] };
const STEPS = ["L0", "L1", "L2", "L3", "L4"] as const;

export default async function SchoolTask({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data } = await supabase.rpc("app_school_task", { p_id: id });
  if (!data) notFound();
  const d = data as Data;
  const show = (m: Marks) => Object.entries(m ?? {}).map(([k, v]) => `${k}: ${t(`sc.lv.${v as "L0"}`)}`).join(", ");
  const picks = (
    <div className="flex flex-wrap gap-3">{d.task.domains.map((x) => (
      <label key={x}>{x}<select name={`lv:${x}`} required defaultValue="" className="input mt-1"><option value="" disabled>—</option>{STEPS.map((s) => <option key={s} value={s}>{t(`sc.lv.${s}`)}</option>)}</select></label>
    ))}</div>
  );
  const note = <textarea name="note" required minLength={10} maxLength={8000} className="input min-h-20" aria-label={t("sc.markNote")} placeholder={t("sc.markNote")} />;
  return (
    <div className="space-y-5">
      <Link href="/truong-hoc" className="text-[var(--brand)] underline">{t("wk.back")}</Link>
      <section className="card space-y-2">
        <h2 className="text-lg font-bold">{d.task.title}</h2>
        <p className="text-slate-500">{t("sc.teacher", { n: d.task.teacher })} · {d.task.domains.join(", ")} · {t(`sc.s.${d.task.supervision}`)}{d.task.due_on && ` · ${t("sc.due")} ${vnDate(locale, d.task.due_on)}`}</p>
        <p className="whitespace-pre-line">{d.task.instructions}</p><p className="whitespace-pre-line"><b>{t("sc.ai")}:</b> {d.task.ai_rule}</p>
        <p className="text-xs text-slate-500">{t("sc.rule")}</p>
        {d.task.status === "OPEN" ? (d.mine || d.admin) && <ActionForm action={school.bind(null, "taskClose")} ghost submit={t("sc.close")}><input type="hidden" name="id" value={id} /></ActionForm> : <span className="badge">{t("sc.closed")}</span>}
      </section>
      {d.work.map((w) => {
        const hidden = <input type="hidden" name="id" value={w.id} />;
        return (
          <section key={w.id} className="card space-y-2">
            <p><b>{w.pupil}</b> · {w.code}{w.class && ` · ${w.class}`} · {w.stage} <span className="badge ml-1">{t(`sc.w.${w.status}`)}</span></p>
            {w.group_product && <p className="whitespace-pre-line"><b>{t("sc.groupProduct")} ({w.group_name}):</b> {w.group_product}</p>}
            {w.pupil_part && <p className="whitespace-pre-line"><b>{t("sc.own")}:</b> {w.pupil_part}</p>}
            {w.adult_part && <p className="whitespace-pre-line"><b>{t("sc.adult")} ({w.adult_who}):</b> {w.adult_part}</p>}
            {w.support !== null && <p><b>{t("sc.support")}:</b> {t(`sc.sl.s${w.support}`)}</p>}
            {w.marks1 && <p><b>{t("sc.rater", { n: 1, name: w.first_by ?? "" })}:</b> {show(w.marks1)}. {w.note1}</p>}
            {w.marks2 && <p><b>{t("sc.rater", { n: 2, name: w.second_by ?? "" })}:</b> {show(w.marks2)}. {w.note2}</p>}
            {w.final && <p className="font-semibold text-emerald-700">{t("sc.final")}: {show(w.final)}. {w.final_note}</p>}
            {d.task.status === "OPEN" && (w.status === "ASSIGNED" || w.status === "RECORDED") && (
              <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("sc.record")}</summary>
                <ActionForm action={school.bind(null, "workRecord")} submit={t("wk.save")} className="mt-2 space-y-3">
                  {hidden}
                  {d.task.is_group && <><label className="block">{t("sc.groupName")}<input name="groupName" required maxLength={200} defaultValue={w.group_name ?? ""} className="input mt-1" /></label><label className="block">{t("sc.groupProduct")}<textarea name="groupProduct" required minLength={10} defaultValue={w.group_product ?? ""} className="input mt-1 min-h-20" /></label></>}
                  <label className="block">{t("sc.own")}<textarea name="own" required minLength={10} defaultValue={w.pupil_part ?? ""} className="input mt-1 min-h-24" /></label>
                  <label className="block">{t("sc.support")}<select name="support" required defaultValue={w.support ?? ""} className="input mt-1"><option value="" disabled>—</option>{([0, 1, 2, 3] as const).map((x) => <option key={x} value={x}>{t(`sc.sl.s${x}`)}</option>)}</select></label>
                  <label className="block">{t("sc.adult")}<textarea name="adult" defaultValue={w.adult_part ?? ""} className="input mt-1 min-h-16" /></label>
                  <label className="block">{t("sc.adultWho")}<input name="adultWho" maxLength={200} defaultValue={w.adult_who ?? ""} className="input mt-1" /></label>
                  <p className="text-xs text-slate-500">{t("sc.secret")}</p>
                </ActionForm>
              </details>
            )}
            {(w.status === "RECORDED" || (w.status === "MARKED" && !w.i_marked)) && (
              <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("sc.mark")}</summary>
                <ActionForm action={school.bind(null, "workMark")} submit={t("sc.mark")} className="mt-2 space-y-3">{hidden}{w.status === "MARKED" && <p className="text-slate-500">{t("sc.blind")}</p>}{picks}{note}</ActionForm>
              </details>
            )}
            {w.status === "DISAGREED" && d.admin && !w.i_marked && <ActionForm action={school.bind(null, "workSettle")} submit={t("sc.settle")}>{hidden}{picks}{note}</ActionForm>}
          </section>
        );
      })}
    </div>
  );
}
