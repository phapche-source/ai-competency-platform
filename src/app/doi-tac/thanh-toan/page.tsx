import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge, vnDate } from "@/components/fields";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { formatVnd } from "@/lib/booking/types";
import { applyVoucherAction } from "@/lib/partner/actions";
import { requirePartner } from "@/lib/partner/me";
import { rpc } from "@/lib/rpc";

type Payment = {
  id: string; batch_id: string | null; batch_code: string | null; framework_code: string | null; created_rows: number | null; amount_vnd: number; transfer_reference: string;
  beneficiary_name: string; account_number: string; bank_name: string; reconciliation_status: string; created_at: string;
};

export default async function Page() {
  const [me, { t }, { data, error }] = await Promise.all([requirePartner(), getT(), rpc<{ rows: Payment[] }>("aivac_partner_payments")]);
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("pt.payTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("pt.payNote")}</p></div>
      {error && <p className="card text-red-700">{error}</p>}
      {data && !data.rows.length && <p className="card text-sm text-slate-500">{t("pt.none")}</p>}
      {data?.rows.map((p) => (
        <section key={p.id} className="card space-y-3 text-sm">
          <p className="flex flex-wrap items-center gap-2"><b className="text-lg">{formatVnd(p.amount_vnd)}</b><Badge tone={p.reconciliation_status === "VERIFIED" ? "good" : p.reconciliation_status === "REJECTED" ? "bad" : "warn"}>{t(`pt.pays${p.reconciliation_status}` as MessageKey)}</Badge>
            <span className="text-slate-500">{[p.batch_code, p.framework_code, p.created_rows && t("pt.clMembers", { n: p.created_rows }), vnDate(p.created_at)].filter(Boolean).join(" · ")}</span></p>
          {p.reconciliation_status !== "VERIFIED" && <>
            <p>{t("pt.payAccount")}: <b>{p.account_number}</b> · {p.bank_name} · {p.beneficiary_name}</p>
            <p>{t("pt.payRef")}: <b className="rounded bg-yellow-100 px-2 py-0.5 font-mono">{p.transfer_reference}</b></p>
            {me.isAdmin && p.batch_id && p.reconciliation_status === "PENDING" && (
              <details><summary className="cursor-pointer text-[var(--brand)]">{t("pt.vHave")}</summary>
                <ActionForm action={applyVoucherAction} ghost submit={t("pt.vApply")} className="mt-2 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="batch_id" value={p.batch_id} /><input name="code" required maxLength={30} aria-label={t("pt.vCode")} className="input !w-48" />
                </ActionForm>
              </details>
            )}
          </>}
        </section>
      ))}
    </div>
  );
}
