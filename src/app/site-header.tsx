"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Item = { href: string; label: string; strong?: boolean };

/** AIVAC wordmark with the slogan as live text (the old image had a typo in the slogan). */
export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <span className="inline-flex flex-col items-stretch leading-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/site/logo-mark-white.png" alt="AIVAC" className={size === "lg" ? "h-8 w-auto" : "h-6 w-auto"} />
      <span className={`mt-1 whitespace-nowrap text-center font-semibold tracking-wide text-white ${size === "lg" ? "text-[11px]" : "text-[8.5px]"}`}>
        AI Skill. Global Standards
      </span>
    </span>
  );
}

/** Blue top bar in the AIVAC (aivac.vn) style; collapses into a ☰ menu on phones. */
export function SiteHeader({ items, right, menuLabel = "Menu" }: { items: Item[]; right: React.ReactNode; menuLabel?: string }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);

  return (
    <header className="sticky top-0 z-50 border-b border-[#003b8e]/40 bg-[var(--blue)] text-white">
      <div className="mx-auto flex max-w-7xl items-center gap-x-6 px-4 py-2.5">
        <Link href="/" className="shrink-0" aria-label="AIVAC"><Logo /></Link>
        <nav className="hidden flex-wrap gap-x-5 gap-y-1 text-sm lg:flex">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className={i.strong ? "font-semibold text-amber-300 hover:text-amber-200" : "font-medium text-white/85 hover:text-white"}>{i.label}</Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-3 text-sm lg:flex">{right}</div>
        <button type="button" className="ml-auto rounded-md p-2 text-2xl leading-none hover:bg-white/10 lg:hidden"
          aria-label={menuLabel} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "✕" : "☰"}
        </button>
      </div>
      {open && (
        <div className="border-t border-white/15 px-4 pb-4 lg:hidden">
          <nav className="flex flex-col py-2 text-base">
            {items.map((i) => (
              <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
                className={`border-b border-white/10 py-2.5 ${i.strong ? "font-semibold text-amber-300" : "font-medium text-white/90"}`}>{i.label}</Link>
            ))}
          </nav>
          <div className="flex flex-wrap items-center gap-3 pt-2 text-sm">{right}</div>
        </div>
      )}
    </header>
  );
}
