import { hasAnyRole, requireRole } from "@/lib/auth";
import { contentLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { nlsError } from "@/lib/nls/api";
import { ActionForm } from "../../action-form";
import { blueprintStatusAction } from "../actions";
import { pickProgram } from "../data";
import { BANK_VIEW, BLUEPRINT_EDIT, type Blueprint } from "../shared";
import { ProgramSwitch } from "../tabs";
import { BlueprintEditor } from "./editor";

export default async function Blueprints({ searchParams }: { searchParams: Promise<{ ct?: string }> }) {
  const user = await requireRole(BANK_VIEW);
  const [q, { t, locale }] = await Promise.all([searchParams, getT()]);
  const lang = contentLang(locale);
  let picked, list: Blueprint[];
  try {
    picked = await pickProgram(q.ct);
    list = await examCall("ap_blueprints_list", { p_program: picked.program.code });
  } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  const { programs, program: p } = picked;
  const choices = { program: p.code, prefix: p.prefix, levels: p.levels ?? [], branches: p.branches ?? [], topics: p.topics ?? [] };
  const canEdit = hasAnyRole(user, BLUEPRINT_EDIT);
  return (
    <div className="space-y-5">
      <ProgramSwitch programs={programs.map((x) => ({ code: x.code, label: x.name[lang] }))} current={p.code} />
      {canEdit && <details className="card"><summary className="cursor-pointer font-semibold">{t("nlm.bpNew")}</summary><div className="mt-3"><BlueprintEditor key={`${p.code}${list.length}`} {...choices} /></div></details>}
      {!list.length && <p className="card text-sm text-slate-500">{t("nlm.empty")}</p>}
      {list.map((b) => {
        const c = b.check;
        return (
          <section key={b.id} className="card space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2"><b className="min-w-0 flex-1 basis-60 text-base">{b.title}</b><span className="font-mono text-xs text-slate-500">{b.code}</span>
              <span className="badge">{t(`nl.kind.${b.kind}` as MessageKey)}</span><span className="badge">{p.branches?.find((x) => x.code === b.branch_code)?.name[lang] ?? t("nlm.anyBranch")}</span>
              <span className={`badge ${b.status === "ACTIVE" ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(`nlm.bs.${b.status}` as MessageKey)}</span></div>
            <p className="text-slate-600">{t("nlm.bpSummary", { n: c.items, m: b.minutes, k: b.tasks.reduce((s, x) => s + x.n, 0), p: b.practical_minutes })}</p>
            {b.status !== "RETIRED" && <div className="space-y-1">
              {!c.short.length && !c.tasks_short.length && <p className="text-emerald-800">{t("nlm.bpOk")}</p>}
              {c.short.length > 0 && <p className="text-amber-800">{t("nlm.bpShort", { list: c.short.slice(0, 8).map((x) => `${p.prefix}${x.topic} ${x.level} ${t(`nlm.df.${x.difficulty}` as MessageKey)} ${x.have}/${x.need}`).join("; ") + (c.short.length > 8 ? "…" : "") })}</p>}
              {c.tasks_short.length > 0 && <p className="text-amber-800">{t("nlm.bpTaskShort", { list: c.tasks_short.map((x) => `${x.level} ${x.have}/${x.need}`).join("; ") })}</p>}
              {c.gates_missing.length > 0 && <p className="text-amber-800">{t("nlm.bpGates", { list: c.gates_missing.join(", ") })}</p>}
            </div>}
            {canEdit && b.status !== "RETIRED" && (
              <div className="flex flex-wrap gap-3">
                {b.status === "DRAFT" && !b.mine && <ActionForm action={blueprintStatusAction} submit={t("nlm.approve")}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="to" value="ACTIVE" /></ActionForm>}
                <ActionForm action={blueprintStatusAction} submit={t("nlm.retire")} ghost confirm={`${t("nlm.retire")}?`}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="to" value="RETIRED" /></ActionForm>
              </div>
            )}
            {canEdit && b.status === "DRAFT" && <details><summary className="cursor-pointer font-medium">{t("nlm.config")}</summary><div className="mt-3"><BlueprintEditor {...choices} blueprint={b} /></div></details>}
          </section>
        );
      })}
    </div>
  );
}
