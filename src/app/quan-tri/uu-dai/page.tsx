import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge, Field, FRAMEWORKS, Pick, Ticks, vnDate } from "@/components/fields";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { requireRole } from "@/lib/auth";
import { formatVnd } from "@/lib/booking/types";
import { saveVoucherAction, setVoucherAction } from "@/lib/partner/actions";
import { rpc } from "@/lib/rpc";

type Voucher = {
  id: string; code: string; kind: "PERCENT" | "AMOUNT"; value: number; org_name: string | null; frameworks: string[]; max_uses: number; used: number; discount_vnd: number;
  valid_from: string; valid_to: string; status: "DRAFT" | "ACTIVE" | "PAUSED"; note: string | null; mine: boolean; created_by: string | null; approved_by: string | null;
};

export default async function Page() {
  await requireRole(["FINANCE", "PRODUCT_OWNER"]);
  const [{ t }, { data, error }] = await Promise.all([getT(), rpc<{ rows: Voucher[]; orgs: { id: string; name: string }[] }>("app_vouchers")]);
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("pt.vTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("pt.vLead")}</p></div>
      {error && <p className="card text-red-700">{error}</p>}
      <details className="card">
        <summary className="cursor-pointer font-semibold">{t("pt.vNew")}</summary>
        <ActionForm action={saveVoucherAction} submit={t("pt.vNew")} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field name="code" required minLength={4} maxLength={30} label={t("pt.vCode")} />
          <Pick name="kind" label={t("pt.vKind")} options={(["PERCENT", "AMOUNT"] as const).map((x) => ({ value: x, label: t(`pt.v${x}`) }))} />
          <Field name="value" type="number" min={1} required label={t("pt.vValue")} hint={t("pt.vPercentNote")} />
          <Field name="max_uses" type="number" min={1} required label={t("pt.vMax")} />
          <Field name="valid_from" type="date" label={t("pt.from")} />
          <Field name="valid_to" type="date" required label={t("pt.to")} />
          <Pick name="org_id" label={t("pt.vOrg")} empty={t("pt.vAny")} options={(data?.orgs ?? []).map((o) => ({ value: o.id, label: o.name }))} />
          <Field name="note" label={t("pt.note")} />
          <Ticks className="sm:col-span-2" name="frameworks" label={t("pt.vScope")} options={FRAMEWORKS} />
        </ActionForm>
      </details>
      <section className="card overflow-x-auto">
        {!data?.rows.length ? <p className="text-sm text-slate-500">{t("pt.none")}</p> : (
          <table className="tbl">
            <thead><tr><th>{t("pt.vCode")}</th><th>{t("pt.vValue")}</th><th>{t("pt.vUsed")}</th><th>{t("pt.to")}</th><th>{t("pt.status")}</th><th /></tr></thead>
            <tbody>
              {data.rows.map((v) => (
                <tr key={v.id}>
                  <td><b className="font-mono">{v.code}</b><br /><span className="text-xs text-slate-500">{v.org_name ?? t("pt.vAny")}{v.frameworks.length ? ` · ${v.frameworks.join(", ")}` : ""}</span></td>
                  <td>{v.kind === "PERCENT" ? `${v.value}%` : formatVnd(v.value)}</td>
                  <td>{v.used}/{v.max_uses}<br /><span className="text-xs text-slate-500">{t("pt.vTotal")} {formatVnd(v.discount_vnd)}</span></td>
                  <td className="whitespace-nowrap">{vnDate(v.valid_to)}</td>
                  <td><Badge tone={v.status === "ACTIVE" ? "good" : v.status === "DRAFT" ? "warn" : "plain"}>{t(`pt.vs${v.status}` as MessageKey)}</Badge><br /><span className="text-xs text-slate-500">{v.created_by}{v.approved_by ? ` → ${v.approved_by}` : ""}</span></td>
                  <td>{v.status !== "ACTIVE" && v.mine ? <span className="text-xs text-slate-500">{t("pt.vMine")}</span> : (
                    <ActionForm action={setVoucherAction} ghost submit={t(v.status === "ACTIVE" ? "pt.vPause" : "pt.vActivate")}>
                      <input type="hidden" name="id" value={v.id} /><input type="hidden" name="status" value={v.status === "ACTIVE" ? "PAUSED" : "ACTIVE"} />
                    </ActionForm>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
