import { ImportRoster } from "@/app/quan-tri/don-vi/import-roster";
import { Badge, vnDate } from "@/components/fields";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { loadSchedule } from "@/lib/booking/server";
import { formatVnd } from "@/lib/booking/types";
import { requirePartner } from "@/lib/partner/me";
import { slotOptions } from "@/lib/partner/slots";
import { rpc } from "@/lib/rpc";
import type { Cohort } from "../lop/cohort-form";
import { confirmOwnAction, previewOwnAction } from "./actions";

type Batch = { id: string; batch_code: string | null; file_name: string | null; framework_code: string | null; exam_date: string | null; created_rows: number; total_rows: number; total_amount_vnd: number; status: string };

export default async function Page({ searchParams }: { searchParams: Promise<{ lop?: string }> }) {
  const [me, { t, locale }, { slots }, cohorts, batches, { lop }] = await Promise.all([
    requirePartner(), getT(), loadSchedule(), rpc<Cohort[]>("app_partner_cohorts"), rpc<{ rows: Batch[] }>("aivac_partner_batches"), searchParams,
  ]);
  const rows = batches.data?.rows.filter((b) => b.status !== "DRAFT" && b.status !== "PREVIEW_READY") ?? [];
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("pt.rgTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("pt.rgLead")}</p></div>
      {me.isAdmin
        ? <ImportRoster cohorts={(cohorts.data ?? []).filter((c) => c.is_active && c.members).map((c) => ({ id: c.id, label: `${c.name} (${c.members})` }))} cohort={lop}
            slots={slotOptions(slots, locale, t)} preview={previewOwnAction} confirm={confirmOwnAction} template="/doi-tac/mau" />
        : <p className="card text-sm">{t("pt.rgAdminOnly")}</p>}
      <section className="card overflow-x-auto">
        <h2 className="mb-3 font-semibold">{t("pt.rgBatches")}</h2>
        {!rows.length ? <p className="text-sm text-slate-500">{t("pt.none")}</p> : (
          <table className="tbl">
            <thead><tr><th>{t("pt.bCode")}</th><th>{t("pt.framework")}</th><th>{t("pt.bDate")}</th><th>{t("pt.bCount")}</th><th>{t("pt.bAmount")}</th><th>{t("pt.status")}</th></tr></thead>
            <tbody>{rows.map((b) => (
              <tr key={b.id}><td>{b.batch_code}<br /><span className="text-xs text-slate-500">{b.file_name}</span></td><td>{b.framework_code}</td><td>{vnDate(b.exam_date)}</td><td>{b.created_rows}/{b.total_rows}</td><td>{formatVnd(b.total_amount_vnd)}</td>
                <td><Badge tone={b.status === "PARTIAL" ? "warn" : "good"}>{t(`pt.bs${b.status}` as MessageKey)}</Badge></td></tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </div>
  );
}
