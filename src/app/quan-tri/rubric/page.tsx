import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

type Row = { id: string; code: string; title: string; domain: string; population: string | null; level: string | null; criteria: number; samples: number; drafts: number; tasks: number };

export default async function Rubrics() {
  await requireRole(["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "SME_REVIEWER", "EXAM_BOARD", "FAIRNESS_REVIEWER"]);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_rubrics");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("mr.nav")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("mr.rbLead")}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("mr.rbName")}</th><th>{t("tk.pops")}</th><th>{t("mr.crit")}</th><th>{t("mr.tasks")}</th><th>{t("mr.smp")}</th></tr></thead>
          <tbody>{(data as Row[]).map((r) => (
            <tr key={r.id}>
              <td><Link className="text-[var(--brand)] underline" href={`/quan-tri/rubric/${r.id}`}>{r.title}</Link>{r.domain === "COMMON" && <span className="badge ml-1">{t("mr.common")}</span>}<div className="font-mono text-xs text-slate-500">{r.code}</div></td>
              <td>{r.population} {r.level}</td><td>{r.criteria}</td><td>{r.tasks}</td><td>{r.samples}{r.drafts > 0 && <span className="ml-1 text-xs text-amber-800">{t("mr.drafts", { n: r.drafts })}</span>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
