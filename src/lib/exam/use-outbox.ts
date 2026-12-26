"use client";
import { useEffect, useRef, useState } from "react";
import { Outbox, type ItemResult, type OutboxState } from "./outbox";

/** Outbox tied to a component: resends when the network returns and when the page is closed. */
export function useOutbox<V>(name: string, url: string, hooks: { onResult?: (r: ItemResult) => void; onServerTime?: (now: number) => void }) {
  const [state, setState] = useState<OutboxState>({ status: "idle", pending: 0, error: null });
  const latest = useRef(hooks);
  useEffect(() => { latest.current = hooks; });
  const [box] = useState(() => new Outbox<V>(name, url, {
    onState: setState,
    onResult: (r) => latest.current.onResult?.(r),
    onServerTime: (n) => latest.current.onServerTime?.(n),
  }));

  useEffect(() => {
    box.resume();
    void box.flush(); // whatever a reload or crash left behind
    const online = () => void box.flush();
    const leaving = () => box.beacon();
    const warn = (e: BeforeUnloadEvent) => { if (box.size) e.preventDefault(); };
    window.addEventListener("online", online);
    window.addEventListener("pagehide", leaving);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("pagehide", leaving);
      window.removeEventListener("beforeunload", warn);
      box.stop();
    };
  }, [box]);

  return { box, state };
}
