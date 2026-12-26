import { CHECKIN_ROLES, hasAnyRole, requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { RuleSection } from "./rule-section";
import { RULE_FIELDS, type Rule, type RuleKind } from "./shared";

export async function generateMetadata() {
  return { title: `${(await getT()).t("eo.ruTitle")} · V-THRIVE` };
}

export default async function ExamRules() {
  const [user, { t }, supabase] = await Promise.all([requireRole(CHECKIN_ROLES), getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_exam_rules");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const rules = data as Rule[];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("eo.ruTitle")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">{t("eo.ruLead")}</p>
      </div>
      {(Object.keys(RULE_FIELDS) as RuleKind[]).map((k) => (
        <RuleSection key={k} kind={k} rules={rules.filter((r) => r.kind === k)} canApprove={hasAnyRole(user, ["PRODUCT_OWNER", "EXAM_BOARD"])} />
      ))}
    </div>
  );
}
