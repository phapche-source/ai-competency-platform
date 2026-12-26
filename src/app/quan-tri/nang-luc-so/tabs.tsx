"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

/** Section tabs. The chosen programme (?ct=) stays when moving between them. */
export function Tabs({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  const ct = useSearchParams().get("ct");
  const current = [...items].sort((a, b) => b.href.length - a.href.length).find((i) => path === i.href || path.startsWith(`${i.href}/`));
  return (
    <nav className="flex flex-wrap gap-1 border-b border-slate-200 text-sm">
      {items.map((i) => (
        <Link key={i.href} href={ct ? `${i.href}?ct=${ct}` : i.href} aria-current={i === current ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2 ${i === current ? "border-[var(--brand)] font-semibold text-[var(--brand)]" : "border-transparent text-slate-600 hover:text-slate-900"}`}>{i.label}</Link>
      ))}
    </nav>
  );
}

export function ProgramSwitch({ programs, current }: { programs: { code: string; label: string }[]; current: string }) {
  const path = usePathname();
  return (
    <div className="flex flex-wrap gap-2 text-sm">
      {programs.map((p) => (
        <Link key={p.code} href={`${path}?ct=${p.code}`} aria-current={p.code === current ? "true" : undefined}
          className={`rounded-full border px-3 py-1.5 ${p.code === current ? "border-[var(--brand)] bg-[var(--brand-soft)] font-semibold text-[var(--brand)]" : "border-slate-300 bg-white"}`}>{p.label}</Link>
      ))}
    </div>
  );
}
