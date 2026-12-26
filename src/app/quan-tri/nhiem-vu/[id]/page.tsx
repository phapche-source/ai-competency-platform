import Link from "next/link";
import { notFound } from "next/navigation";
import { hasAnyRole, requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { ROLE_LABEL } from "@/lib/roles";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { moveTaskAction } from "../actions";
import { TASK_EDIT, TASK_VIEW, type Need, type TaskDetail, type TaskPayload } from "../shared";
import { TaskEditor, type Part } from "./editor";

const empty: TaskPayload = {
  id: null, level_code: "L1", component_type: "", population_codes: [], domain_codes: [], title_vi: "", title_en: "", scenario_vi: "", scenario_en: "",
  expected_outputs: "", permitted_ai_tools: ["ChatGPT", "Microsoft Copilot", "Gemini"], prohibited_actions: "", verification_rules: "", duration_text: "", criteria: [],
};

export default async function TaskPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ f?: string; l?: string; k?: string; copy?: string }> }) {
  const user = await requireRole(TASK_VIEW);
  const [{ id }, sp, { t, locale }, supabase] = await Promise.all([params, searchParams, getT(), createUserClient()]);
  const canEdit = hasAnyRole(user, TASK_EDIT);
  const isNew = id === "moi";
  const source = isNew ? sp.copy : id;
  if (!isNew && !UUID.test(id)) notFound();
  const [board, detail] = await Promise.all([
    supabase.rpc("app_practical_tasks_board"),
    source && UUID.test(source) ? supabase.rpc("app_practical_task_get", { p_task_id: source }) : Promise.resolve({ data: null, error: null }),
  ]);
  const error = board.error ?? detail.error;
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const parts: Part[] = (board.data as { need: Need[] }).need.filter((n) => n.population === "F1").map((n) => ({ level: n.level, component: n.component, marks: n.marks }));
  const d = detail.data as TaskDetail | null;
  const start = parts.find((p) => p.level === sp.l && p.component === sp.k) ?? parts[0];
  const value: TaskPayload = d ? {
    id: isNew ? null : d.id, level_code: d.level_code, component_type: d.component_type ?? "", population_codes: d.population_codes, domain_codes: d.domain_codes,
    title_vi: d.title_vi, title_en: d.title_en, scenario_vi: d.scenario_vi, scenario_en: d.scenario_en, expected_outputs: d.expected_outputs,
    permitted_ai_tools: d.permitted_ai_tools, prohibited_actions: d.prohibited_actions, verification_rules: d.verification_rules, duration_text: d.duration_text ?? "",
    // Older tables used a weight per criterion; folding it into the marks gives the same result.
    criteria: d.criteria.map((c) => ({ title: c.title, is_critical: c.is_critical, levels: c.levels.map((l) => ({ score: Number(l.score) * Number(c.weight ?? 1), descriptor: l.descriptor })) })),
  } : { ...empty, level_code: start?.level ?? "L1", component_type: start?.component ?? "", population_codes: /^F[1-6]$/.test(sp.f ?? "") ? [sp.f!] : [] };
  const editable = canEdit && (isNew || (!!d && !d.used && ["DRAFT", "REVISION"].includes(d.status)));
  const role = (r: string) => (locale === "vi" && ROLE_LABEL[r]) || r;

  return (
    <div className="space-y-5">
      <Link href="/quan-tri/nhiem-vu" className="text-sm text-[var(--brand)] underline">← {t("tk.back")}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">{isNew ? (d ? t("tk.copied") : t("tk.new")) : d?.task_code}</h1>
        {!isNew && d && <span className="badge">{t(`tk.st.${d.status}` as MessageKey)}</span>}
        {!isNew && canEdit && <Link className="btn-ghost ml-auto" href={`/quan-tri/nhiem-vu/moi?copy=${id}`}>{t("tk.copy")}</Link>}
      </div>
      {!isNew && d?.used && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("desk.e.TASK_IN_USE")}</p>}
      {!isNew && d && d.next.length > 0 && (
        <section className="card space-y-3 text-sm">
          <h2 className="font-semibold">{t("tk.next")}</h2>
          {d.status === "DRAFT" && <p className="text-slate-600">{t("tk.nextNote")}</p>}
          {!d.next.some((n) => n.allowed) && <p className="text-slate-600">{t("tk.needRole", { role: [...new Set(d.next.map((n) => role(n.role)))].join(", ") })}</p>}
          <div className="flex flex-wrap gap-4">
            {d.next.filter((n) => n.allowed).map((n) => (
              <ActionForm key={`${d.status}-${n.to}`} action={moveTaskAction} submit={`→ ${t(`tk.st.${n.to}` as MessageKey)}`} ghost className="space-y-2">
                <input type="hidden" name="id" value={d.id} /><input type="hidden" name="to" value={n.to} />
                <input name="note" maxLength={1000} placeholder={t("tk.moveNote")} aria-label={t("tk.moveNote")} className="input" />
              </ActionForm>
            ))}
          </div>
        </section>
      )}
      <TaskEditor key={isNew ? `new-${sp.copy ?? ""}-${sp.f}-${sp.l}-${sp.k}` : `${id}-${d?.status}`} initial={value} parts={parts} editable={editable} />
    </div>
  );
}
