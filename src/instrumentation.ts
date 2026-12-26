/**
 * Background jobs that run inside the web server.
 *
 * Daily international science news: the server checks every hour and, from 07:00 Vietnam time,
 * fetches the day's news once (the database skips the run if one happened in the last 20 hours,
 * so restarts or several replicas never post twice).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // The server runs on UTC; dates written by server pages must show Vietnam time.
  process.env.TZ ??= "Asia/Ho_Chi_Minh";
  await startExpiredExamSweep();
  await startLifecycleEmails();
  await startAuditSeal();
  await startRetention();
  await startOutbound();
  if ((process.env.NEWS_INGEST_SECRET ?? "").length < 24 || process.env.NEWS_AUTO === "off") return;
  const { runNewsIngest } = await import("@/lib/news/ingest");
  const tick = async () => {
    const vnHour = (new Date().getUTCHours() + 7) % 24;
    if (vnHour < 7) return;
    try {
      const r = await runNewsIngest("auto");
      if (!r.skipped) console.log(`[news] fetched ${r.fetched}, new ${r.candidates}, added ${r.added}${r.note ? ` (${r.note})` : ""}`);
    } catch (e) {
      console.error("[news] daily run failed:", e);
    }
  };
  setTimeout(tick, 2 * 60_000);
  setInterval(tick, 60 * 60_000);
}

/** Closes abandoned exams every 5 minutes, whether or not automatic emails are on. */
async function startExpiredExamSweep() {
  if ((process.env.EMAIL_WORKER_SECRET ?? "").length < 24) return;
  const { closeExpiredSessions } = await import("@/lib/exam/close-expired");
  const tick = async () => {
    try {
      const r = await closeExpiredSessions();
      if (r.theory || r.practical || r.failed) console.log(`[exam] closed ${r.theory} theory, ${r.practical} practical, failed ${r.failed}`);
    } catch (e) {
      console.error("[exam] closing expired exams failed:", e);
    }
  };
  setTimeout(tick, 30_000);
  setInterval(tick, 5 * 60_000);
}

/** Reminders and result notices: every 5 minutes, only when LIFECYCLE_EMAILS=on. */
async function startLifecycleEmails() {
  if (process.env.LIFECYCLE_EMAILS !== "on" || (process.env.EMAIL_WORKER_SECRET ?? "").length < 24) return;
  const { runLifecycleEmails } = await import("@/lib/email/lifecycle-worker");
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const r = await runLifecycleEmails();
      if (r.claimed) console.log(`[email] due ${r.claimed}, sent ${r.sent}, failed ${r.failed}`);
    } catch (e) {
      console.error("[email] run failed:", e);
    } finally {
      busy = false;
    }
  };
  setTimeout(tick, 60_000);
  setInterval(tick, 5 * 60_000);
}

/** Seals the activity log every hour, so a later change to an old line can be detected. */
async function startAuditSeal() {
  if ((process.env.EMAIL_WORKER_SECRET ?? "").length < 24) return;
  const { sealAuditLog } = await import("@/lib/jobs/audit-seal");
  const tick = () => sealAuditLog().catch((e) => console.error("[audit] sealing failed:", e));
  setTimeout(tick, 90_000);
  setInterval(tick, 60 * 60_000);
}

/** Deletes data past its approved retention, once a day. Does nothing until an owner turns it on (Dữ liệu cá nhân > Thời hạn lưu). */
async function startRetention() {
  if ((process.env.EMAIL_WORKER_SECRET ?? "").length < 24) return;
  const { runRetention } = await import("@/lib/jobs/retention");
  const tick = () => runRetention().catch((e) => console.error("[retention] failed:", e));
  setTimeout(tick, 10 * 60_000);
  setInterval(tick, 24 * 60 * 60_000);
}

/** Webhooks and learning records for outside systems, every minute. Nothing waits unless someone set one up (Tích hợp). */
async function startOutbound() {
  if ((process.env.EMAIL_WORKER_SECRET ?? "").length < 24) return;
  // This check around the import keeps Node-only modules out of the copy of this file built for the edge runtime.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { sendOutbound } = await import("@/lib/jobs/outbound");
    const tick = () => sendOutbound().catch((e) => console.error("[outbound] failed:", e));
    setTimeout(tick, 45_000);
    setInterval(tick, 60_000);
  }
}
