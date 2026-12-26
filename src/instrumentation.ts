/**
 * Starts the background jobs that run inside the web server. What they do, how often and what they
 * need is in src/lib/jobs/registry.ts; staff follow them on the page Hệ thống > Việc chạy nền.
 */
export async function register() {
  // This check around the import also keeps Node-only modules out of the copy of this file built for the edge runtime.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // The server runs on UTC; dates written by server pages must show Vietnam time.
    process.env.TZ ??= "Asia/Ho_Chi_Minh";
    const { JOBS, missingFor, runJob } = await import("@/lib/jobs/registry");
    for (const key of Object.keys(JOBS) as (keyof typeof JOBS)[]) {
      if (missingFor(key).length) continue;
      setTimeout(() => void runJob(key), JOBS[key].first);
      setInterval(() => void runJob(key), JOBS[key].every);
    }
  }
}
