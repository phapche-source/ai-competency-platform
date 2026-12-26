import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { requireRole } from "@/lib/auth";
import { JOBS, missingFor, type JobKey } from "@/lib/jobs/registry";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Badge, PageHead, Table } from "../../ui";
import { runJobAction } from "../actions";
import { SYSTEM_ROLES, type JobRun, type JobState } from "../shared";

export default async function Page() {
  await requireRole(SYSTEM_ROLES);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_jobs_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as { jobs: JobState[]; runs: JobRun[]; off: string[] };
  const name = (k: string) => t(`sy.jb.${k}` as MessageKey);
  return (
    <div className="space-y-6">
      <PageHead title={t("sy.jbTitle")} lead={t("sy.jbLead")} />
      <Table empty={false} head={[t("sy.jbJob"), t("sy.jbEvery"), t("sx.status"), t("sy.jbLast"), ""]}>
        {(Object.keys(JOBS) as JobKey[]).map((k) => {
          const s = d.jobs.find((j) => j.job === k);
          const missing = missingFor(k);
          const every = JOBS[k].every / 60_000;
          const late = s && Date.now() - Date.parse(s.last_end) > (JOBS[k].every * 2 + 10 * 60_000);
          return (
            <tr key={k}>
              <td><b>{name(k)}</b></td>
              <td className="whitespace-nowrap">{every >= 60 ? t("sy.hours", { n: every / 60 }) : t("sx.minutes", { n: every })}</td>
              <td>{missing.length ? <><Badge>{t("sy.jbOff")}</Badge><div className="text-xs">{t("sy.jbMissing", { names: missing.join(", ") })}</div></> : d.off.includes(k) ? <Badge>{t("ig.off")}</Badge> : !s ? <Badge>{t("sy.jbNotYet")}</Badge> : !s.last_ok ? <Badge tone="red">{t("sy.jbErr", { n: s.fails })}</Badge> : late ? <Badge tone="amber">{t("sy.jbLate")}</Badge> : <Badge tone="green">{t("sy.jbOk")}</Badge>}</td>
              <td className="text-xs">{s && whenVn(s.last_end, locale)}<div className="max-w-xs break-words text-slate-500">{s?.last_note}</div></td>
              <td>{!missing.length && <ActionForm action={runJobAction} submit={t("sy.jbRun")} ghost><input type="hidden" name="job" value={k} /></ActionForm>}</td>
            </tr>
          );
        })}
      </Table>
      <h2 className="text-lg font-semibold">{t("sy.jbRuns")}</h2>
      <Table empty={!d.runs.length && t("sx.none")} head={[t("lg.when"), t("sy.jbJob"), t("sx.status"), t("lg.note"), t("lg.who")]}>
        {d.runs.map((r) => <tr key={r.id} className="text-xs"><td className="whitespace-nowrap">{whenVn(r.ended_at, locale)}</td><td>{name(r.job)}</td><td><Badge tone={r.ok ? "green" : "red"}>{t(r.ok ? "sy.jbOk" : "sy.jbBad")}</Badge></td><td className="max-w-md break-words">{r.note}</td><td>{r.by ?? t("sx.system")}</td></tr>)}
      </Table>
    </div>
  );
}
