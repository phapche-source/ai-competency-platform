"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Item = { href: string; label: string; strong?: boolean };
type Account = { email: string; bell: { href: string; label: string; count: number }; items: Item[]; menuLabel: string; signedInLabel: string; logoutLabel: string; logout: () => Promise<void> };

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

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/**
 * Blue top bar in the AIVAC (aivac.vn) style, always on one line. Personal pages live in the
 * account menu; below 1280px everything except the main button moves into the ☰ menu.
 */
export function SiteHeader({ items, account, login, cta, lang, menuLabel }: {
  items: Item[]; account: Account | null; login: Item; cta: Item; lang: React.ReactNode; menuLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);

  return (
    <header className="sticky top-0 z-50 bg-[var(--blue)] text-white shadow-md shadow-blue-950/10">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-4">
        <Link href="/" className="shrink-0" aria-label="AIVAC"><Logo /></Link>
        <nav className="hidden items-center text-sm xl:flex">
          {items.map((i) => {
            const on = isActive(path, i.href);
            return (
              <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-2.5 py-2 transition ${on ? "bg-white/15" : "hover:bg-white/10"} ${i.strong ? "font-semibold text-amber-300" : on ? "font-medium text-white" : "font-medium text-white/85 hover:text-white"}`}>
                {i.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-1 text-sm sm:gap-2">
          <div className="hidden xl:block">{lang}</div>
          {!account && (
            <Link href={login.href} className="hidden whitespace-nowrap rounded-full px-3 py-2 font-medium text-white/90 transition hover:bg-white/10 hover:text-white xl:block">{login.label}</Link>
          )}
          <Link href={cta.href} className="truncate rounded-full bg-white px-3 py-2 text-[13px] font-semibold sm:px-4 sm:text-sm text-[var(--blue)] transition hover:bg-[var(--sky)]">{cta.label}</Link>
          {account && (
            <Link href={account.bell.href} aria-label={account.bell.count ? `${account.bell.label} (${account.bell.count})` : account.bell.label} className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9a6 6 0 1112 0c0 5 2 6 2 7H4c0-1 2-2 2-7M10 20h4" /></svg>
              {account.bell.count > 0 && <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4">{account.bell.count > 99 ? "99+" : account.bell.count}</span>}
            </Link>
          )}
          {account && <div className="hidden xl:block"><AccountMenu account={account} path={path} /></div>}
          <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 xl:hidden"
            aria-label={menuLabel} aria-expanded={open} onClick={() => setOpen(!open)}>
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} />
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-white/15 px-4 pb-5 xl:hidden">
          <nav className="flex flex-col py-2">
            {[...items, ...(account?.items ?? [])].map((i) => {
              const on = isActive(path, i.href);
              return (
                <Link key={i.href} href={i.href} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined}
                  className={`rounded-lg px-3 py-3 ${on ? "bg-white/15" : "hover:bg-white/10"} ${i.strong ? "font-semibold text-amber-300" : "font-medium text-white/90"}`}>{i.label}</Link>
              );
            })}
          </nav>
          <div className="flex flex-wrap items-center gap-3 border-t border-white/15 px-3 pt-4 text-sm">
            {lang}
            {account ? (
              <>
                <span className="min-w-0 flex-1 truncate text-white/75">{account.email}</span>
                <form action={account.logout}>
                  <button className="whitespace-nowrap rounded-full border border-white/40 px-4 py-2 font-medium hover:bg-white/10">{account.logoutLabel}</button>
                </form>
              </>
            ) : (
              <Link href={login.href} onClick={() => setOpen(false)} className="ml-auto whitespace-nowrap rounded-full border border-white/40 px-4 py-2 font-medium hover:bg-white/10">{login.label}</Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function AccountMenu({ account, path }: { account: Account; path: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button ref={button} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${account.menuLabel}: ${account.email}`}
        className="flex items-center gap-1 rounded-full p-1 pr-2 transition hover:bg-white/10">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--navy)] text-sm font-semibold uppercase">{account.email.slice(0, 1) || "?"}</span>
        <svg viewBox="0 0 24 24" className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 text-slate-800 shadow-xl">
          <div className="px-3 pb-3 pt-2">
            <p className="text-xs text-slate-500">{account.signedInLabel}</p>
            <p className="break-all font-semibold text-[var(--navy)]">{account.email}</p>
          </div>
          <nav className="border-t border-slate-100 py-1">
            {account.items.map((i) => (
              <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
                className="block rounded-lg px-3 py-2.5 font-medium hover:bg-[var(--sky)]">{i.label}</Link>
            ))}
          </nav>
          <form action={account.logout} className="border-t border-slate-100 pt-1">
            <button className="w-full rounded-lg px-3 py-2.5 text-left font-medium text-slate-600 hover:bg-slate-100">{account.logoutLabel}</button>
          </form>
        </div>
      )}
    </div>
  );
}
