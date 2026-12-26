"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Second-level links inside one admin section. */
export function Tabs({ label, items }: { label: string; items: { href: string; label: string }[] }) {
  const path = usePathname();
  const current = items.filter((i) => path === i.href || path.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav aria-label={label} className="mb-5 flex flex-wrap gap-1 border-b border-slate-200 pb-2 text-sm">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i === current ? "page" : undefined}
          className={`rounded-lg px-3 py-1.5 ${i === current ? "bg-[var(--sky)] font-semibold text-[var(--blue)]" : "text-slate-600 hover:bg-slate-50"}`}>{i.label}</Link>
      ))}
    </nav>
  );
}
