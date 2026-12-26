"use server";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { sendConfirmationAsStaff } from "@/lib/booking/server";
import { formatVnd, type BookingCard } from "@/lib/booking/types";
import { rpcError, UUID, type ActionResult } from "@/lib/rpc-error";

const FINANCE_ROLES = ["FINANCE", "PRODUCT_OWNER"];
type State = { error?: string; ok?: string } | undefined;

/** Manual reconciliation: the accountant matched a bank statement line to this booking. Sends the congratulations email. */
export async function confirmPaymentAction(_prev: State, form: FormData): Promise<State> {
  await requireRole(FINANCE_ROLES);
  const { t } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_finance_confirm_payment", {
    p_booking_id: String(form.get("booking_id") ?? ""),
    p_bank_txn_ref: String(form.get("txn_ref") ?? "").trim(),
    p_payer_name: String(form.get("payer") ?? "").trim(),
    p_received_at: String(form.get("received_at") ?? "") ? new Date(String(form.get("received_at"))).toISOString() : null,
    p_proof_source: String(form.get("source") ?? "BANK_STATEMENT"),
    p_note: String(form.get("note") ?? "").trim() || null,
  });
  if (error) return { error: t("fin.err", { msg: error.message }) };
  const card = data as BookingCard & { already?: boolean };
  const sent = await sendConfirmationAsStaff(card);
  revalidatePath("/quan-tri/thanh-toan");
  return sent.status === "SENT" ? { ok: t("fin.okSent", { email: card.email }) } : { error: t("fin.okNotSent", { msg: sent.error ?? sent.status }) };
}

export async function resendEmailAction(_prev: State, form: FormData): Promise<State> {
  await requireRole([...FINANCE_ROLES, "EXAM_OPS"]);
  const { t } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_booking_email_data", { p_booking_id: String(form.get("booking_id") ?? "") });
  if (error || !data) return { error: t("fin.err", { msg: error?.message ?? "" }) };
  const sent = await sendConfirmationAsStaff(data as BookingCard);
  revalidatePath("/quan-tri/thanh-toan");
  return sent.status === "SENT" ? { ok: t("fin.okSent", { email: (data as BookingCard).email }) } : { error: t("fin.okNotSent", { msg: sent.error ?? sent.status }) };
}

/** The accountant has sent the refund: close it with the bank reference. */
export async function refundDoneAction(form: FormData): Promise<ActionResult> {
  await requireRole(FINANCE_ROLES);
  const { t } = await getT();
  const id = String(form.get("booking_id") ?? "");
  if (!UUID.test(id)) return { error: t("desk.e.BOOKING_NOT_FOUND") };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_booking_refunded", { p_booking_id: id, p_bank_ref: String(form.get("bank_ref") ?? "").trim() });
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/thanh-toan");
  return { ok: t("rf.ok", { fee: formatVnd((data as { refund_vnd: number }).refund_vnd) }) };
}

/** Creates a new webhook secret, stores only its sha256, shows it once. */
export async function rotateWebhookSecretAction(_prev: { secret?: string; error?: string } | undefined, form: FormData) {
  await requireRole(["PRODUCT_OWNER", "TECH_LEAD"]);
  const secret = randomBytes(32).toString("hex");
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("app_set_payment_webhook_secret", {
    p_secret_sha256: createHash("sha256").update(secret).digest("hex"),
    p_provider: String(form.get("provider") ?? "sepay"),
  });
  if (error) return { error: error.message };
  return { secret };
}
