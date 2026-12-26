import { getSessionUser, hasAnyRole, requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { contentLang, type MessageKey } from "@/i18n/config";
import { nlsError } from "@/lib/nls/api";
import { ActionForm } from "../action-form";
import { saveProgramAction, vneidModeAction } from "./actions";
import { loadPrograms } from "./data";
import { CONFIG_ROLES, HOME_ROLES, RATE, VNEID_ROLES, type AdminProgram } from "./shared";
import { redirect } from "next/navigation";

export default async function Programs() {
  const user = await getSessionUser();
  if (!hasAnyRole(user, HOME_ROLES) && hasAnyRole(user, RATE)) redirect("/quan-tri/nang-luc-so/cham");
  await requireRole(HOME_ROLES);
  const { t, locale } = await getT();
  const lang = contentLang(locale);
  let data;
  try { data = await loadPrograms(); } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  const canEdit = hasAnyRole(user, CONFIG_ROLES);
  return (
    <div className="space-y-5">
      <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{t("nlm.draftNote")}</p>
      {data.programs.map((p) => (
        <section key={p.code} className="card space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{p.name[lang]}</h2><span className="badge">{p.code}</span>
            <span className={`badge ml-auto ${p.status === "OPEN" ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(`nlm.st.${p.status}` as MessageKey)}</span>
          </div>
          <p className="text-slate-600">{t("nlm.separate", { p: p.prefix })}</p>
          {p.engine === "VTHRIVE" ? <p className="text-slate-600">{t("nlm.engineOther")}</p> : (
            <>
              {p.framework && (
                <div className="space-y-1 text-slate-600">
                  <p><b className="text-slate-900">{t("nlm.framework")}:</b> {p.framework.name}. {p.framework.reference}</p>
                  <p>{[t("nlm.topicsN", { n: p.framework.topics }), ...(p.framework.short ? [t("nlm.shortN", { n: p.framework.short })] : []), t("nlm.descN", { n: p.framework.descriptors }), t("nlm.mapN", { n: p.framework.mappings, m: p.framework.mappings_open })].join(" · ")}</p>
                  <p className="text-xs">{t("nlm.mapHint")}</p>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Progress label={t("nlm.bankItems")} n={p.bank.items_active} target={p.targets.items} more={t("nlm.inWork", { n: p.bank.items - p.bank.items_active })} />
                <Progress label={t("nlm.bankTasks")} n={p.task_bank.tasks_active} target={p.targets.tasks} more={t("nlm.inWork", { n: p.task_bank.tasks - p.task_bank.tasks_active })} />
              </div>
              <Coverage program={p} title={t("nlm.coverage")} lang={lang} />
              {canEdit && <Config program={p} />}
            </>
          )}
        </section>
      ))}
      {hasAnyRole(user, VNEID_ROLES) && (
        <section className="card space-y-3 text-sm">
          <h2 className="text-base font-semibold">{t("nlm.vneidTitle")}</h2>
          <p className="text-slate-600">{t("nlm.vneidLead")}</p>
          <ActionForm action={vneidModeAction} submit={t("desk.save")} className="flex flex-wrap items-center gap-3">
            <select name="mode" aria-label={t("nlm.vneidTitle")} className="input !w-auto" defaultValue={data.vneid}>{["OFF", "MOCK"].map((m) => <option key={m} value={m}>{t(`nlm.vs.${m}` as MessageKey)}</option>)}</select>
          </ActionForm>
        </section>
      )}
    </div>
  );
}

function Progress({ label, n, target, more }: { label: string; n: number; target: number; more: string }) {
  return (
    <div>
      <div className="flex justify-between"><span>{label}</span><b className="tabular-nums">{n}/{target}</b></div>
      <div className="mt-1 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-[var(--brand)]" style={{ width: `${target ? Math.min(100, (100 * n) / target) : 0}%` }} /></div>
      <p className="mt-1 text-xs text-slate-500">{more}</p>
    </div>
  );
}

function Coverage({ program: p, title, lang }: { program: AdminProgram; title: string; lang: "vi" | "en" }) {
  const count = (topic: string, level: string, active: boolean) => p.bank.by_topic.filter((x) => x.topic === topic && x.level === level && (!active || x.status === "ACTIVE")).reduce((s, x) => s + x.n, 0);
  return (
    <details>
      <summary className="cursor-pointer font-semibold">{title}</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="tbl">
          <thead><tr><th />{p.levels?.map((l) => <th key={l.code} className="!text-center" title={l.name[lang]}>{l.code}</th>)}</tr></thead>
          <tbody>{p.topics?.map((x) => (
            <tr key={x.code}><td><span className="font-mono text-xs text-slate-500">{p.prefix}{x.code}</span> {x.vi}</td>
              {p.levels?.map((l) => { const all = count(x.code, l.code, false); return <td key={l.code} className={`!text-center tabular-nums ${all ? "" : "text-slate-300"}`}>{count(x.code, l.code, true)}/{all}</td>; })}</tr>
          ))}</tbody>
        </table>
      </div>
    </details>
  );
}

async function Config({ program: p }: { program: AdminProgram }) {
  const { t } = await getT();
  const s = p.scoring;
  const number = (name: string, label: MessageKey, value: number, step = "1") => <label key={name}>{t(label)}<input name={name} type="number" step={step} min={0} required className="input mt-1" defaultValue={value} /></label>;
  return (
    <details>
      <summary className="cursor-pointer font-semibold">{t("nlm.config")}</summary>
      <ActionForm action={saveProgramAction} submit={t("desk.save")} className="mt-3 space-y-4">
        <input type="hidden" name="code" value={p.code} />
        <div className="grid gap-4 sm:grid-cols-3">
          <label>{t("nlm.status")}<select name="status" className="input mt-1" defaultValue={p.status}>{["DRAFT", "OPEN", "CLOSED"].map((x) => <option key={x} value={x}>{t(`nlm.st.${x}` as MessageKey)}</option>)}</select></label>
          {number("item_target", "nlm.itemTarget", p.targets.items)}{number("task_target", "nlm.taskTarget", p.targets.tasks)}
          {number("EASY", "nlm.wEASY", s.weights.EASY, "0.1")}{number("MEDIUM", "nlm.wMEDIUM", s.weights.MEDIUM, "0.1")}{number("HARD", "nlm.wHARD", s.weights.HARD, "0.1")}
          {number("theory_max", "nlm.theoryMax", s.theory_max)}{number("practical_max", "nlm.practicalMax", s.practical_max)}{number("level_pass", "nlm.levelPass", s.level_pass)}
          {number("snapshot_seconds", "nlm.snapshot", p.snapshot_seconds)}
          <label>{t("nlm.vneidMode")}<select name="vneid_mode" className="input mt-1" defaultValue={p.vneid_mode}>{["OFF", "OPTIONAL", "REQUIRED"].map((x) => <option key={x} value={x}>{t(`nlm.vm.${x}` as MessageKey)}</option>)}</select></label>
        </div>
        <label className="block">{t("nlm.gates")}<textarea name="gates" rows={3} className="input mt-1 font-mono" defaultValue={s.gates.map((g) => `${g.code}, ${g.min}`).join("\n")} /></label>
        <label className="flex items-center gap-2"><input type="checkbox" name="provisional" defaultChecked={!!s.provisional} />{t("nlm.provisional")}</label>
      </ActionForm>
    </details>
  );
}
