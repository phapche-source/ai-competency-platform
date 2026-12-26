/**
 * Durable queue for exam work. Every change is written to this browser's storage first and
 * leaves it only when the server confirms it, so a dropped connection, a reload or a closed
 * tab never loses an answer. One request runs at a time; the latest value per key wins.
 */

/** ok/drop: finished with this change. retry: try again later. closed: the exam has ended. auth: the candidate must sign in again. */
export type Outcome = "ok" | "drop" | "retry" | "closed" | "auth";
export type ItemResult = { id: string; outcome: Outcome; error?: string };
export type SaveReply = { now: number; results: ItemResult[] };
export type OutboxState = { status: "idle" | "saving" | "saved" | "offline" | "error" | "auth"; pending: number; error: string | null };

const STORE = "aivac-exam:";
const KEEP_MS = 7 * 86_400_000;
const BATCH = 25;

type Stored<V> = { at: number; items: Record<string, V> };

export function readStored<V>(name: string): Record<string, V> {
  try {
    const s = JSON.parse(localStorage.getItem(STORE + name) ?? "null") as Stored<V> | null;
    return s?.items ?? {};
  } catch {
    return {};
  }
}

/** When the unsent work of this exam was last written on this computer. */
export function storedAt(name: string): number {
  try { return (JSON.parse(localStorage.getItem(STORE + name) ?? "null") as { at?: number } | null)?.at ?? Date.now(); } catch { return Date.now(); }
}

/** Forget work left behind by old exams on a shared computer. */
function sweepOld() {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(STORE)) continue;
      const at = (JSON.parse(localStorage.getItem(k) ?? "{}") as { at?: number }).at ?? 0;
      if (Date.now() - at > KEEP_MS) localStorage.removeItem(k);
    }
  } catch { /* storage blocked: the queue still works in memory */ }
}

/** JSON POST that fails after `timeoutMs` instead of hanging on a dead connection. */
export async function postJson<T>(url: string, body: unknown, timeoutMs = 15_000): Promise<T> {
  const r = await fetch(url, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs), cache: "no-store",
  });
  if (!r.ok && r.status !== 401) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as T;
}

export class Outbox<V> {
  private pending: Map<string, V>;
  /** When a change typed letter by letter may be sent; missing = now. */
  private due = new Map<string, number>();
  private running: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private fails = 0;
  private stopped = false;

  constructor(
    private name: string,
    private url: string,
    private hooks: { onState: (s: OutboxState) => void; onResult?: (r: ItemResult) => void; onServerTime?: (now: number) => void },
  ) {
    sweepOld();
    this.pending = new Map(Object.entries(readStored<V>(name)));
  }

  get size() { return this.pending.size; }

  /** Queue a change. `delayMs` groups fast typing into one request; the copy in this browser is written at once. */
  put(id: string, value: V, delayMs = 0) {
    this.pending.delete(id);
    this.pending.set(id, value);
    if (!delayMs) this.due.delete(id);
    else if (!this.due.has(id)) this.due.set(id, Date.now() + delayMs);
    this.persist();
    if (!delayMs) void this.flush();
    else if (!this.running && !this.timer) this.wake(delayMs);
  }

  /** Send now, typed changes included. Resolves when the queue is empty or the attempt failed. */
  flushAll(): Promise<void> {
    this.due.clear();
    return this.flush();
  }

  flush(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    this.running ??= this.run().finally(() => { this.running = null; });
    return this.running;
  }

  /** Keep sending until everything is confirmed or time runs out. */
  async drain(ms: number): Promise<boolean> {
    const end = Date.now() + ms;
    while (this.pending.size && !this.stopped && Date.now() < end) {
      await this.flushAll();
      if (this.pending.size) await new Promise((r) => setTimeout(r, 700));
    }
    return !this.pending.size;
  }

  /** Last chance when the page is being closed; the stored copy stays until confirmed on the next visit. */
  beacon() {
    if (!this.pending.size || this.stopped) return;
    const items = Array.from(this.pending, ([id, value]) => ({ id, value })).slice(0, BATCH);
    navigator.sendBeacon?.(this.url, new Blob([JSON.stringify({ items })], { type: "application/json" }));
  }

  /** The exam is submitted: nothing more to send. */
  clear() {
    this.pending.clear();
    this.due.clear();
    this.stop();
    try { localStorage.removeItem(STORE + this.name); } catch { /* storage blocked */ }
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  resume() { this.stopped = false; }

  private persist() {
    try {
      if (this.pending.size) localStorage.setItem(STORE + this.name, JSON.stringify({ at: Date.now(), items: Object.fromEntries(this.pending) } satisfies Stored<V>));
      else localStorage.removeItem(STORE + this.name);
    } catch { /* storage full or blocked: keep working from memory */ }
  }

  private emit(status: OutboxState["status"], error: string | null = null) {
    this.hooks.onState({ status, pending: this.pending.size, error });
  }

  private retryLater() {
    this.fails += 1;
    if (this.stopped) return;
    const wait = Math.min(15_000, 1000 * 2 ** Math.min(4, this.fails - 1)) * (0.7 + Math.random() * 0.6);
    this.wake(wait);
  }

  private wake(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, ms);
  }

  private async run() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    while (this.pending.size && !this.stopped) {
      const at = Date.now();
      const batch = Array.from(this.pending).filter(([id]) => (this.due.get(id) ?? 0) <= at).slice(0, BATCH);
      if (!batch.length) {
        this.wake(Math.max(50, Math.min(...Array.from(this.pending.keys(), (id) => this.due.get(id) ?? 0)) - at));
        return;
      }
      for (const [id] of batch) this.due.delete(id);
      // While retrying keep showing the problem, so the status line does not flicker.
      if (!this.fails) this.emit("saving");
      let reply: SaveReply;
      const sentAt = Date.now();
      try {
        reply = await postJson<SaveReply>(this.url, { items: batch.map(([id, value]) => ({ id, value })) });
        if (!Array.isArray(reply.results)) throw new Error("bad reply");
      } catch {
        if (this.stopped) return;
        this.emit("offline");
        this.retryLater();
        return;
      }
      if (reply.now) this.hooks.onServerTime?.(reply.now + (Date.now() - sentAt) / 2);
      const sent = new Map(batch);
      let problem: ItemResult | null = null;
      for (const r of reply.results) {
        if (r.outcome === "ok" || r.outcome === "drop" || r.outcome === "closed") {
          // Changed again while this request was on its way: keep the newer value queued.
          if (this.pending.get(r.id) === sent.get(r.id)) this.pending.delete(r.id);
        }
        if (r.outcome !== "ok") problem = r;
        this.hooks.onResult?.(r);
      }
      this.persist();
      if (this.stopped) return;
      if (problem && (problem.outcome === "retry" || problem.outcome === "auth")) {
        this.emit(problem.outcome === "auth" ? "auth" : "error", problem.error ?? null);
        this.retryLater();
        return;
      }
      this.fails = 0;
      if (!this.pending.size) this.emit(problem ? "error" : "saved", problem?.error ?? null);
    }
  }
}
