"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";

type Clock = { now: () => number; sync: (serverNow: number) => void };
const Ctx = createContext<Clock | null>(null);

/**
 * Server time for the exam room. It starts counting when the page arrives, not when the runner
 * appears after check-in, and it runs on the browser's steady timer, so neither a slow check-in
 * nor a changed computer clock moves the countdown.
 */
export function ExamClock({ serverNow, children }: { serverNow: number; children: React.ReactNode }) {
  const base = useRef({ server: serverNow, local: 0 });
  useEffect(() => { base.current = { server: serverNow, local: performance.now() }; }, [serverNow]);
  const now = useCallback(() => base.current.server + performance.now() - base.current.local, []);
  const sync = useCallback((server: number) => { base.current = { server, local: performance.now() }; }, []);
  // A sleeping laptop stops the browser's timer, so ask the server again on return and once a minute.
  useEffect(() => {
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      const t0 = performance.now();
      const r = await fetch("/api/ping", { cache: "no-store", signal: AbortSignal.timeout(8_000) }).then((x) => x.json()).catch(() => null) as { t?: number } | null;
      const trip = performance.now() - t0;
      if (r?.t && trip < 3_000) sync(r.t + trip / 2);
    };
    const id = setInterval(ask, 60_000);
    document.addEventListener("visibilitychange", ask);
    window.addEventListener("online", ask);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", ask); window.removeEventListener("online", ask); };
  }, [sync]);
  const value = useMemo(() => ({ now, sync }), [now, sync]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useExamClock(): Clock {
  const c = useContext(Ctx);
  if (!c) throw new Error("ExamClock missing");
  return c;
}
