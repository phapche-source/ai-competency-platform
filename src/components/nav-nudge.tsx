"use client";
import { useEffect, useState } from "react";

const EVERY = 200, FOR = 15_000;

/**
 * With a loading.tsx at the root, React (Next 15.5) often prepares a long page after a link or a save and then waits
 * for some other update before showing it: the person clicks and nothing changes until the next click. This empty
 * component supplies that update for a few seconds after every click or sent form. Measured on a 300-paragraph
 * page: 0 of 6 clicks worked without it. Remove it once a Next.js upgrade passes the same check without it.
 */
export function NavNudge() {
  const [, set] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      const end = Date.now() + FOR;
      timer = setInterval(() => (Date.now() > end ? clearInterval(timer) : set((n) => n + 1)), EVERY);
    };
    // Captured, so that a page that stops the event does not hide it; Enter in a form also arrives as "submit".
    document.addEventListener("click", start, true);
    document.addEventListener("submit", start, true);
    window.addEventListener("popstate", start);
    return () => {
      clearInterval(timer);
      document.removeEventListener("click", start, true);
      document.removeEventListener("submit", start, true);
      window.removeEventListener("popstate", start);
    };
  }, []);
  return null;
}
