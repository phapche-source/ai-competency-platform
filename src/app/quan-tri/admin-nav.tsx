"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Item = { href: string; label: string };

/** Admin sections: a side list on computers, a folded list above the page on phones. */
export function AdminNav({ title, items }: { title: string; items: Item[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  // The longest matching address wins, so /ngan-hang/nhap doesn't also light up /ngan-hang.
  const current = items
    .filter((i) => !i.href.includes("#") && (path === i.href || path.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <aside className="self-start rounded-2xl border border-slate-200/80 bg-white p-2 text-sm shadow-sm shadow-blue-950/5">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left font-semibold text-[var(--navy)] lg:hidden">
        <span>{title}{current ? `: ${current.label}` : ""}</span>
        <svg viewBox="0 0 24 24" className={`h-5 w-5 shrink-0 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
      </button>
      <p className="hidden px-3 pb-1 pt-2 font-semibold text-[var(--navy)] lg:block">{title}</p>
      <nav className={`${open ? "block" : "hidden"} lg:block`}>
        {items.map((i) => (
          <Link key={i.href} href={i.href} aria-current={i === current ? "page" : undefined} onClick={() => setOpen(false)}
            className={`block rounded-lg px-3 py-2 transition ${i === current ? "bg-[var(--sky)] font-semibold text-[var(--blue)]" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}>
            {i.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
