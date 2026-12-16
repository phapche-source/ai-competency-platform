import "server-only";

/**
 * Sends one email through Resend's HTTP API. Configure on the server:
 *   RESEND_API_KEY   (required; never sent to the browser)
 *   EMAIL_FROM       (default "AIVAC Việt Nam <thi@aivac.vn>", domain must be verified in Resend)
 *   EMAIL_REPLY_TO   (default admin@aivac.vn)
 */
export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY);

export type Attachment = { filename: string; content: Buffer; contentType?: string; contentId?: string };
export type SendResult = { status: "SENT" | "FAILED" | "BLOCKED_NO_RESEND"; id: string | null; error: string | null };

export async function sendEmail(msg: { to: string; subject: string; html: string; text: string; attachments?: Attachment[]; idempotencyKey?: string }): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { status: "BLOCKED_NO_RESEND", id: null, error: "RESEND_API_KEY missing" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(msg.idempotencyKey ? { "Idempotency-Key": msg.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "AIVAC Việt Nam <thi@aivac.vn>",
        reply_to: process.env.EMAIL_REPLY_TO || "admin@aivac.vn",
        to: [msg.to],
        subject: msg.subject.replace(/[\r\n]+/g, " ").slice(0, 250),
        html: msg.html,
        text: msg.text,
        attachments: msg.attachments?.map((a) => ({
          filename: a.filename,
          content: a.content.toString("base64"),
          ...(a.contentType ? { content_type: a.contentType } : {}),
          ...(a.contentId ? { content_id: a.contentId } : {}),
        })),
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return { status: "FAILED", id: null, error: (body.message || `HTTP_${res.status}`).slice(0, 1000) };
    return { status: "SENT", id: body.id ?? null, error: null };
  } catch (e) {
    return { status: "FAILED", id: null, error: e instanceof Error ? e.message.slice(0, 1000) : "FETCH_FAILED" };
  }
}

export const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
