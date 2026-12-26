"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Tabs for the pages of one admin area. The longest matching address is the current one. */
export function SubNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  const current = items.filter((i) => path === i.href || path.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  if (items.length < 2) return null;
  return (
    <nav className="flex flex-wrap gap-1 border-b border-slate-200 text-sm">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i === current ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2 ${i === current ? "border-[var(--blue)] font-semibold text-[var(--blue)]" : "border-transparent text-slate-600 hover:text-slate-900"}`}>{i.label}</Link>
      ))}
    </nav>
  );
}
