import Link from "next/link";

type Item = { href: string; label: string; strong?: boolean };

/** Blue top bar in the AIVAC (aivac.vn) style. */
export function SiteHeader({ items, right }: { items: Item[]; right: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-50 border-b border-[#003b8e]/40 bg-[var(--blue)] text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
        <Link href="/" className="shrink-0" aria-label="AIVAC">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/site/logo-white.png" alt="AIVAC" className="h-9 w-auto" />
        </Link>
        <nav className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className={i.strong ? "font-semibold text-amber-300 hover:text-amber-200" : "font-medium text-white/85 hover:text-white"}>{i.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">{right}</div>
      </div>
    </header>
  );
}
