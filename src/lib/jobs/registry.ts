import "server-only";
import { publicClient } from "@/lib/supabase/public";

/** `run` returns a short note when it did something, null when there was nothing to do. `needs` names the settings it cannot work without. */
type Job = { every: number; first: number; needs: string[]; flag?: string; due?: () => boolean; run: () => Promise<string | null> };
const MIN = 60_000;
const list = (o: Record<string, number>) => (Object.values(o).some(Boolean) ? Object.entries(o).map(([k, v]) => `${k}: ${v}`).join(", ") : null);

export const JOBS = {
  exam_sweep: { every: 5 * MIN, first: 30_000, needs: [], run: async () => list(await (await import("@/lib/exam/close-expired")).closeExpiredSessions()) },
  outbound: { every: MIN, first: 45_000, needs: [], flag: "job.outbound", run: async () => list(await (await import("@/lib/jobs/outbound")).sendOutbound()) },
  emails: {
    every: 5 * MIN, first: MIN, needs: ["LIFECYCLE_EMAILS", "RESEND_API_KEY"], flag: "job.emails",
    run: async () => list(await (await import("@/lib/email/lifecycle-worker")).runLifecycleEmails()),
  },
  audit_seal: { every: 60 * MIN, first: 90_000, needs: [], run: async () => list(await (await import("@/lib/jobs/audit-seal")).sealAuditLog()) },
  notices: {
    every: 60 * MIN, first: 3 * MIN, needs: [], flag: "job.notices",
    run: async () => {
      const { data, error } = await publicClient().rpc("app_notice_sweep", { p_secret: process.env.EMAIL_WORKER_SECRET ?? "" });
      if (error) throw new Error(error.message);
      return list({ notices: Number(data) });
    },
  },
  retention: {
    every: 24 * 60 * MIN, first: 10 * MIN, needs: [],
    run: async () => {
      const r = await (await import("@/lib/jobs/retention")).runRetention();
      return r.off ? null : list({ runs: r.runs?.length ?? 0, records: r.runs?.reduce((n, x) => n + x.done, 0) ?? 0 });
    },
  },
  // The database skips the run if one happened in the last 20 hours, so restarts never post twice.
  news: {
    every: 60 * MIN, first: 2 * MIN, needs: ["NEWS_INGEST_SECRET", "ANTHROPIC_API_KEY"], flag: "job.news", due: () => (new Date().getUTCHours() + 7) % 24 >= 7,
    run: async () => {
      const r = await (await import("@/lib/news/ingest")).runNewsIngest("auto");
      return r.skipped ? null : `fetched: ${r.fetched}, new: ${r.candidates}, added: ${r.added}${r.note ? ` (${r.note})` : ""}`;
    },
  },
} satisfies Record<string, Job>;
export type JobKey = keyof typeof JOBS;
export const isJob = (k: string): k is JobKey => Object.hasOwn(JOBS, k);

/** Names of missing settings. LIFECYCLE_EMAILS must say "on"; NEWS_AUTO=off stops the news. */
export function missingFor(key: JobKey): string[] {
  const env = process.env;
  const out = JOBS[key].needs.filter((n) => (n === "LIFECYCLE_EMAILS" ? env[n] !== "on" : !env[n]));
  if ((env.EMAIL_WORKER_SECRET ?? "").length < 24) out.unshift("EMAIL_WORKER_SECRET");
  if (key === "news" && env.NEWS_AUTO === "off") out.push("NEWS_AUTO");
  return out;
}

const busy = new Set<JobKey>();

/** Runs one job and records how it went. A person's run (`by`) ignores the switch and the time of day, never missing settings. */
export async function runJob(key: JobKey, by?: string): Promise<{ ok: boolean; note: string | null; skipped?: boolean }> {
  const job: Job = JOBS[key];
  if (missingFor(key).length || busy.has(key)) return { ok: false, note: null, skipped: true };
  busy.add(key);
  const db = publicClient();
  const started = new Date().toISOString();
  let ok = true, note: string | null = null;
  try {
    if (!by) {
      if (job.due && !job.due()) return { ok, note, skipped: true };
      if (job.flag && (await db.rpc("app_feature_on", { p_key: job.flag })).data === false) return { ok, note, skipped: true };
    }
    note = await job.run();
    if (note) console.log(`[${key}] ${note}`);
  } catch (e) {
    ok = false;
    note = e instanceof Error ? e.message : String(e);
    console.error(`[${key}] failed:`, e);
  } finally {
    busy.delete(key);
  }
  const { error } = await db.rpc("app_job_report", { p_secret: process.env.EMAIL_WORKER_SECRET ?? "", p_job: key, p_started: started, p_ok: ok, p_note: note, p_by: by ?? null });
  if (error) console.error(`[${key}] could not record the run:`, error.message);
  return { ok, note };
}
