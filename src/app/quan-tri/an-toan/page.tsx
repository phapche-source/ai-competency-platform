import { requireRole } from "@/lib/auth";
import { SafetyCases, SafetyReport } from "@/components/safety-cases";
import { getT } from "@/i18n/server";
import { vnTime } from "@/lib/ops/dates";
import type { SafetyCase } from "@/lib/ops/school";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

type Board = { manage: boolean; cases: SafetyCase[]; schools: { name: string; code: string; ready: boolean; contact: string | null; phone: string | null; reviewed_at: string | null }[] };

export default async function ChildSafety() {
  await requireRole(["EXAM_OPS", "EXAM_BOARD", "DPO", "PRODUCT_OWNER", "PROCTOR"]);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_safety_board");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as Board;
  return (
    <div className="space-y-5 text-sm">
      <div><h1 className="text-2xl font-bold">{t("sc.sfTitle")}</h1><p className="mt-1 text-slate-600">{t("sc.sfLead")}</p></div>
      <p className="rounded-lg bg-red-50 px-4 py-3 font-medium text-red-800">{t("sc.emergency")}</p>
      <SafetyReport />
      <SafetyCases rows={d.cases} manage={d.manage} />
      {d.manage && (
        <section className="card space-y-2">
          <h2 className="text-base font-semibold">{t("sc.schools")}</h2>
          {d.schools.map((s) => <p key={s.code}><span className={`badge ${s.ready ? "" : "!bg-amber-100 !text-amber-800"}`}>{t(s.ready ? "sc.ready" : "sc.missing")}</span> <b>{s.name}</b> · {s.contact ?? "—"} · {s.phone ?? "—"}{s.reviewed_at && ` · ${t("sc.reviewed", { at: vnTime(locale, s.reviewed_at) })}`}</p>)}
        </section>
      )}
    </div>
  );
}
