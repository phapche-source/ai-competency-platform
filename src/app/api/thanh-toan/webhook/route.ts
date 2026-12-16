import { NextResponse, type NextRequest } from "next/server";
import { publicClient } from "@/lib/supabase/public";
import { sendBookingConfirmed } from "@/lib/email/booking-emails";
import type { BookingCard } from "@/lib/booking/types";

/**
 * Bank-credit webhook (SePay, Casso or any service that forwards incoming transfers).
 * Auth: the provider sends the shared secret as "Authorization: Apikey <secret>" (SePay),
 * "Authorization: Bearer <secret>", "secure-token: <secret>" (Casso) or ?key=<secret>.
 * The database checks the secret (stored only as sha256), matches the transfer description
 * AIVAC<candidate code> and the amount, confirms the booking, and the congratulations email goes out at once.
 */
type Txn = { ref: string; amount: number; content: string; payer: string | null; at: string | null; inbound: boolean };

function parse(body: unknown): Txn[] {
  const b = body as Record<string, unknown>;
  // Casso: { error: 0, data: [ { tid, amount, description, when, corresponsiveName } ] }
  if (Array.isArray(b?.data)) {
    return (b.data as Record<string, unknown>[]).map((d) => ({
      ref: String(d.tid ?? d.id ?? ""), amount: Number(d.amount ?? 0), content: String(d.description ?? ""),
      payer: (d.corresponsiveName as string) ?? null, at: (d.when as string) ?? null, inbound: Number(d.amount ?? 0) > 0,
    }));
  }
  // SePay: { id, transferType: "in", transferAmount, content, referenceCode, transactionDate }
  return [{
    ref: String(b?.referenceCode || b?.id || ""), amount: Number(b?.transferAmount ?? b?.amount ?? 0),
    content: String(b?.content ?? b?.description ?? ""), payer: null,
    at: typeof b?.transactionDate === "string" ? `${(b.transactionDate as string).replace(" ", "T")}+07:00` : null,
    inbound: (b?.transferType ?? "in") === "in",
  }];
}

function secretOf(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const m = auth.match(/^(?:Apikey|Bearer)\s+(.+)$/i);
  return (m?.[1] ?? req.headers.get("secure-token") ?? req.nextUrl.searchParams.get("key") ?? "").trim();
}

export async function POST(req: NextRequest) {
  const secret = secretOf(req);
  if (secret.length < 24) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, error: "bad_json" }, { status: 400 });

  const db = publicClient();
  const results: { ref: string; result: string }[] = [];
  for (const tx of parse(body)) {
    if (!tx.inbound || !tx.ref || !(tx.amount > 0)) continue;
    const { data, error } = await db.rpc("app_payment_bank_credit", {
      p_secret: secret, p_provider: req.nextUrl.searchParams.get("provider") ?? "bank-webhook", p_bank_txn_ref: tx.ref,
      p_amount: Math.round(tx.amount), p_content: tx.content, p_payer_name: tx.payer, p_received_at: tx.at, p_raw: tx,
    });
    if (error) {
      if (/NOT_AUTHORIZED/.test(error.message)) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
      results.push({ ref: tx.ref, result: `ERROR:${error.message.slice(0, 120)}` });
      continue;
    }
    const r = data as { result: string; booking?: BookingCard };
    results.push({ ref: tx.ref, result: r.result });
    if (r.result === "APPROVED" && r.booking) {
      const sent = await sendBookingConfirmed(r.booking).catch((e) => ({ status: "FAILED" as const, id: null, error: String(e) }));
      await db.rpc("app_booking_email_result_webhook", {
        p_secret: secret, p_booking_id: r.booking.id, p_status: sent.status, p_message_id: sent.id, p_error: sent.error,
      });
    }
  }
  return NextResponse.json({ success: true, results });
}
