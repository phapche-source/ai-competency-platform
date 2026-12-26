import "server-only";
import { publicClient } from "@/lib/supabase/public";
import { emailEnabled } from "./resend";
import { LIFECYCLE_KINDS, sendLifecycle, type DueEmail, type EmailCopy } from "./lifecycle-emails";

/**
 * Sends the emails that are due now. app_email_due claims rows in the database, so two servers
 * never pick the same one; app_email_done records the outcome and schedules a retry on failure.
 */
export async function runLifecycleEmails(limit = 40): Promise<{ claimed: number; sent: number; failed: number }> {
  const secret = process.env.EMAIL_WORKER_SECRET ?? "";
  if (secret.length < 24 || !emailEnabled()) return { claimed: 0, sent: 0, failed: 0 };
  const db = publicClient();
  // Listing the open slots also expires unpaid holds that ran out, which HOLD_EXPIRED depends on.
  const slots = await db.rpc("aivac_public_slots");
  if (slots.error) console.error("[email] could not release expired holds:", slots.error.message);
  const { data, error } = await db.rpc("app_email_due", { p_secret: secret, p_limit: limit });
  if (error) throw new Error(error.message);
  const due = (data as DueEmail[] | null) ?? [];
  // Without the saved wording an email still goes out, in the wording of the code.
  const saved = due.length ? ((await db.rpc("app_email_copies", { p_secret: secret })).data as EmailCopy[] | null) ?? undefined : undefined;
  let sent = 0;
  for (const m of due) {
    const r = LIFECYCLE_KINDS.includes(m.kind)
      ? await sendLifecycle(m, saved).catch((e) => ({ status: "FAILED" as const, id: null, error: String(e) }))
      : { status: "FAILED" as const, id: null, error: "UNKNOWN_KIND" };
    if (r.status === "SENT") sent++;
    const done = await db.rpc("app_email_done", { p_secret: secret, p_id: m.id, p_status: r.status === "SENT" ? "SENT" : "FAILED", p_message_id: r.id, p_error: r.error });
    if (done.error) console.error("[email] could not record result:", done.error.message);
    await new Promise((res) => setTimeout(res, 250)); // stay well under Resend's request rate limit
  }
  return { claimed: due.length, sent, failed: due.length - sent };
}
