"use client";
import { useEffect, useState } from "react";

/** Text that appears only when something has been running for a while. */
export function SlowNote({ active, after = 6000, children }: { active: boolean; after?: number; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!active) return;
    const id = setTimeout(() => setShow(true), after);
    return () => { clearTimeout(id); setShow(false); };
  }, [active, after]);
  return active && show ? <p role="status" className="text-sm text-slate-600">{children}</p> : null;
}
