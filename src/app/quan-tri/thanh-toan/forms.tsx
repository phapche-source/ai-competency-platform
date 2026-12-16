"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { confirmPaymentAction, resendEmailAction, rotateWebhookSecretAction } from "./actions";

export function ConfirmForm({ bookingId }: { bookingId: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(confirmPaymentAction, undefined);
  return (
    <form action={action} className="space-y-2 text-sm">
      <input type="hidden" name="booking_id" value={bookingId} />
      <input name="txn_ref" required minLength={4} placeholder={t("fin.txnPh")} className="input" />
      <input name="payer" required minLength={2} placeholder={t("fin.payerPh")} className="input" />
      <div className="grid grid-cols-2 gap-2">
        <input name="received_at" type="datetime-local" className="input" />
        <select name="source" className="input" defaultValue="BANK_STATEMENT">
          <option value="BANK_STATEMENT">{t("fin.srcStatement")}</option>
          <option value="BANK_API_EXPORT">{t("fin.srcApi")}</option>
        </select>
      </div>
      <button className="btn w-full justify-center" disabled={pending}>{pending ? t("fin.confirming") : t("fin.confirm")}</button>
      {state?.ok && <p className="text-emerald-700">{state.ok}</p>}
      {state?.error && <p className="text-red-600">{state.error}</p>}
    </form>
  );
}

export function ResendForm({ bookingId }: { bookingId: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(resendEmailAction, undefined);
  return (
    <form action={action} className="space-y-2 text-sm">
      <input type="hidden" name="booking_id" value={bookingId} />
      <button className="btn-ghost w-full justify-center" disabled={pending}>{pending ? t("fin.confirming") : t("fin.resend")}</button>
      {state?.ok && <p className="text-emerald-700">{state.ok}</p>}
      {state?.error && <p className="text-red-600">{state.error}</p>}
    </form>
  );
}

export function WebhookSecret() {
  const { t } = useT();
  const [state, action, pending] = useActionState(rotateWebhookSecretAction, undefined);
  return (
    <form action={action} className="space-y-2">
      <div className="flex gap-2">
        <select name="provider" className="input max-w-40" defaultValue="sepay"><option value="sepay">SePay</option><option value="casso">Casso</option><option value="other">{t("fin.other")}</option></select>
        <button className="btn-ghost" disabled={pending}>{t("fin.newSecret")}</button>
      </div>
      {state?.secret && (
        <div className="rounded-lg bg-amber-50 p-3">
          <p className="font-medium text-amber-900">{t("fin.secretOnce")}</p>
          <code className="block break-all font-mono text-xs">{state.secret}</code>
        </div>
      )}
      {state?.error && <p className="text-red-600">{state.error}</p>}
    </form>
  );
}
