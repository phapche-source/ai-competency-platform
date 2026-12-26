export type PeriodQuery = { from?: string; to?: string; framework?: string; org?: string; trial?: string };
const DAY = /^20\d\d-\d\d-\d\d$/;
const valid = (d: string | undefined) => (d && DAY.test(d) && !Number.isNaN(Date.parse(d)) ? d : null);

/** The chosen period, or the last 12 months, in Vietnam time. */
export function period(q: PeriodQuery) {
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const start = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 12, 1)).toISOString().slice(0, 10);
  return { from: valid(q.from) ?? start, to: valid(q.to) ?? today, trial: q.trial === "on", framework: q.framework && /^F[1-6]$/.test(q.framework) ? q.framework : null };
}
