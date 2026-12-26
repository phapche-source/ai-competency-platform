import Link from "next/link";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn, whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { approveRetentionAction, autoRetentionAction, runRetentionAction, saveRetentionAction } from "../actions";
import { DATA_VIEW, type Retention } from "../shared";

export default async function Page() {
  const me = await requireRole(DATA_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_retention_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as Retention;
  const owner = hasAnyRole(me, ["PRODUCT_OWNER"]);
  return (
    <div className="space-y-6">
      <PageHead title={t("sx.rtTitle")} lead={t("sx.rtLead")} />
      <Table empty={!d.policies.length && t("sx.none")} head={[t("sx.rtWhat"), t("sx.rtKeep"), t("sx.status"), t("sx.rtDue"), ""]}>
        {d.policies.map((p) => (
          <tr key={p.id}>
            <td className="max-w-md"><b>{p.code}</b><div>{p.description}</div><div className="text-xs text-slate-500">{[p.basis, p.method].filter(Boolean).join(" · ")}</div></td>
            <td className="whitespace-nowrap">{p.days ? t("sx.days", { n: p.days }) : "–"}</td>
            <td>{p.approved_at ? <><Badge tone="green">{t("sx.rtApproved")}</Badge><div className="text-xs text-slate-500">{p.approved_by} · {dayVn(p.approved_at, locale)}</div></> : <Badge tone="amber">{t("sx.rtDraft")}</Badge>}</td>
            <td className="text-xs">{p.runnable ? t("sx.rtCount", { n: p.due ?? 0, held: p.held ?? 0 }) : p.category === "IDENTITY" ? <Link className="underline" href="/quan-tri/luu-tru-anh">{t("ret.nav")}</Link> : t(p.category === "PROCTORING" ? "sx.rtFiles" : "sx.rtManual")}</td>
            <td className="space-y-1 whitespace-nowrap">
              <div><Modal label={t("sx.edit")} title={p.code}><ActionForm action={saveRetentionAction} submit={t("sx.save")}>
                <p className="text-slate-600">{t("sx.rtEditNote")}</p><input type="hidden" name="id" value={p.id} />
                <label className="block">{t("sx.rtDays")}<input name="days" type="number" min={30} max={7300} required defaultValue={p.days ?? ""} className="input mt-1" /></label>
                <label className="block">{t("sx.rtBasis")}<input name="basis" defaultValue={p.basis ?? ""} className="input mt-1" /></label>
                <label className="block">{t("sx.rtMethod")}<input name="method" defaultValue={p.method ?? ""} className="input mt-1" /></label>
              </ActionForm></Modal></div>
              {owner && !p.approved_at && p.days && <div><Modal label={t("sx.rtApprove")} title={`${t("sx.rtApprove")}: ${p.code}`}><ActionForm action={approveRetentionAction} submit={t("sx.rtApprove")}>
                <p>{t("sx.rtApproveNote", { n: p.days })}</p><input type="hidden" name="id" value={p.id} /><label className="block">{t("sx.rtDays")}<input name="days" type="number" required className="input mt-1" /></label>
              </ActionForm></Modal></div>}
              {p.runnable && p.approved_at && Boolean(p.due) && <div><Modal label={t("sx.rtRun")} title={`${t("sx.rtRun")}: ${p.code}`} danger><ActionForm action={runRetentionAction} submit={t("sx.rtRun")}>
                <p className="rounded-lg bg-red-50 px-3 py-2 text-red-800">{t("sx.rtRunNote", { n: p.due ?? 0, held: p.held ?? 0 })}</p><input type="hidden" name="id" value={p.id} /><label className="block">{t("sx.rtType", { n: p.due ?? 0 })}<input name="count" type="number" required className="input mt-1" /></label>
              </ActionForm></Modal></div>}
            </td>
          </tr>
        ))}
      </Table>
      <section className="card space-y-3 text-sm">
        <p><b>{t("sx.rtAuto")}</b> {t(d.auto ? "sx.rtAutoOn" : "sx.rtAutoOff")}</p>
        {owner && <ActionForm action={autoRetentionAction} submit={t(d.auto ? "sx.rtTurnOff" : "sx.rtTurnOn")} ghost confirm={d.auto ? undefined : t("sx.rtAutoConfirm")}><input type="hidden" name="on" value={d.auto ? "0" : "1"} /></ActionForm>}
      </section>
      <h2 className="text-lg font-semibold">{t("sx.rtRuns")}</h2>
      <Table empty={!d.runs.length && t("sx.rtNoRuns")} head={[t("sx.date"), t("sx.rtWhat"), t("sx.rtRecords"), t("sx.hdTab"), t("sx.who"), ""]}>
        {d.runs.map((r) => (
          <tr key={r.id}><td className="whitespace-nowrap text-xs">{whenVn(r.run_at, locale)}</td><td>{r.code}{r.dry_run && ` (${t("sx.rtDry")})`}{r.notes && <div className="text-xs text-slate-500">{r.notes}</div>}</td><td>{r.records_affected}</td><td>{r.held_back ?? "–"}</td><td className="text-xs">{r.by ?? t("sx.system")}</td>
            <td><Link className="text-[var(--brand)] underline" href={`/quan-tri/du-lieu/bien-ban?id=${r.id}`}>{t("sx.rtCert")}</Link></td></tr>
        ))}
      </Table>
    </div>
  );
}
