import "server-only";

type Line = { active: number; waiting: (() => void)[] };
const lines = new Map<string, Line>();

/**
 * Lets only a few heavy jobs of one kind run at the same time; the others wait their turn.
 * When a whole room presses "start" or "submit" in the same second, the database gets a steady
 * stream instead of a thousand calls at once, and answers keep being saved meanwhile.
 */
export async function inTurn<T>(kind: string, max: number, job: () => Promise<T>): Promise<T> {
  let line = lines.get(kind);
  if (!line) lines.set(kind, (line = { active: 0, waiting: [] }));
  const l = line;
  if (l.active >= max) await new Promise<void>((go) => l.waiting.push(go)); // the finisher hands its place over
  else l.active += 1;
  try {
    return await job();
  } finally {
    const next = l.waiting.shift();
    if (next) next();
    else l.active -= 1;
  }
}
