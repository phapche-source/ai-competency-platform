"use client";
import { useEffect, useState } from "react";

/**
 * After a save, the new page arrives in pieces. With a loading screen (loading.tsx) in place, React sometimes
 * misses the arrival of the last piece and keeps the old page, and "working…", on screen although the data was
 * saved. Any small update makes React look again, so give it one shortly after each request to our server ends.
 */
export function ScreenRefresher() {
  const [, tick] = useState(0);
  useEffect(() => {
    if (typeof PerformanceObserver === "undefined") return;
    const timers = new Set<number>();
    const later = (ms: number) => {
      const id = window.setTimeout(() => { timers.delete(id); tick((n) => n + 1); }, ms);
      timers.add(id);
    };
    const seen = new PerformanceObserver((list) => {
      const ours = (list.getEntries() as PerformanceResourceTiming[]).some((e) => e.initiatorType === "fetch" && e.name.startsWith(window.location.origin));
      if (ours) { later(50); later(500); }
    });
    seen.observe({ type: "resource" });
    return () => { seen.disconnect(); timers.forEach((id) => window.clearTimeout(id)); };
  }, []);
  return null;
}
