import { createUserClient } from "@/lib/supabase/server";
import Link from "next/link";
import { AssembleButton, FormStep } from "./form-buttons";
import { FORM_ROLES } from "./shared";
import { itemCounts } from "@/lib/bank/coverage";
import { getSessionUser, hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";

export async function generateMetadata() {
  return { title: `${(await getT()).t("adm.fmTitle")} · V-THRIVE` };
}


export default async function Forms() {
  await requireRole(STAFF_ROLES);
  const supabase = await createUserClient();
  const { t } = await getT();
  const user = await getSessionUser();
  // Same roles as the database functions behind each button.
  const can = {
    preview: hasAnyRole(user, FORM_ROLES),
    assemble: hasAnyRole(user, ["BLUEPRINT_OWNER", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD"]),
    submit: hasAnyRole(user, ["EXAM_OPS", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER"]),
    approve: hasAnyRole(user, ["EXAM_OPS", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER", "CHIEF_RATER"]),
    seal: hasAnyRole(user, ["EXAM_OPS", "EXAM_BOARD", "BLUEPRINT_OWNER", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER", "TECH_LEAD"]),
  };
  const formStatus = (s: string) => { const k = `adm.formStatus.${s}` as MessageKey; const v = t(k); return v === k ? s : v; };
  const [{ data: bps, error: bpErr }, { data: forms, error: fErr }, items] = await Promise.all([
    supabase.from("blueprints").select("id,blueprint_code,population_framework_code,total_items,duration_minutes,status").like("blueprint_code", "VT-THEORY-%").neq("status", "RETIRED").order("blueprint_code"),
    supabase.from("exam_forms").select("id,blueprint_id,form_code,status,item_count,generated_at,sealed_at,sealed_hash").order("generated_at", { ascending: false }),
    itemCounts(),
  ]);
  const ready = new Map<string, number>();
  for (const i of items) if (i.population && i.status === "ACTIVE" && i.kind === "THEORY_MCQ") ready.set(i.population, (ready.get(i.population) ?? 0) + i.n);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("adm.fmTitle")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("adm.fmLead")}</p>
      </div>
      {bpErr && <p className="card text-red-700">{t("adm.fmBpError", { msg: bpErr.message })}</p>}
      {fErr && <p className="card text-sm text-amber-700">{t("adm.fmRoleNote")}</p>}
      {(bps ?? []).map((b) => {
        const mine = (forms ?? []).filter((f) => f.blueprint_id === b.id);
        const have = ready.get(b.population_framework_code) ?? 0;
        return (
          <section key={b.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-semibold">{b.blueprint_code}</h2>
              <span className="badge">{b.population_framework_code}</span>
              <span className="text-sm text-slate-500">{t("adm.fmMeta", { n: b.total_items, m: b.duration_minutes ?? "—", s: b.status })}</span>
              <span className={`ml-auto text-sm ${have >= b.total_items ? "text-emerald-700" : "text-amber-700"}`}>{t("adm.fmReady", { have, total: b.total_items })}</span>
            </div>
            {can.assemble && <AssembleButton blueprintId={b.id} blueprintCode={b.blueprint_code} />}
            {mine.length > 0 && (
              <div className="overflow-x-auto"><table className="tbl">
                <thead><tr><th>{t("adm.fmCode")}</th><th>{t("adm.fmCount")}</th><th>{t("adm.status")}</th><th>{t("adm.fmActions")}</th></tr></thead>
                <tbody>
                  {mine.map((f) => (
                    <tr key={f.id}>
                      <td className="font-mono text-xs">{f.form_code}</td>
                      <td>{f.item_count}/{b.total_items}</td>
                      <td>{formStatus(f.status)}{f.sealed_hash && <span className="ml-1 font-mono text-[10px] text-slate-400" title={f.sealed_hash}>#{f.sealed_hash.slice(0, 8)}</span>}</td>
                      <td className="space-x-2">
                        {can.preview && <Link className="btn-ghost !px-2 !py-1 text-xs" href={`/quan-tri/de-thi/${f.id}`}>{t("fp.view")}</Link>}
                        {can.submit && ["draft", "generated"].includes(f.status) && <FormStep formId={f.id} step="submit" label={t("adm.fmSubmit")} />}
                        {can.approve && ["under_review", "approved"].includes(f.status) && <><FormStep formId={f.id} step="approve" label={t("adm.fmApprove")} /><FormStep formId={f.id} step="reject" label={t("adm.fmReject")} ghost /></>}
                        {can.seal && f.status === "approved" && <FormStep formId={f.id} step="seal" label={t("adm.fmSeal")} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </section>
        );
      })}
    </div>
  );
}
