/**
 * Daily international science news: the server checks every hour and, from 07:00 Vietnam time,
 * fetches the day's news once (the database skips the run if one happened in the last 20 hours,
 * so restarts or several replicas never post twice).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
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
