"use client";
import { useRef } from "react";
import { setLocaleAction } from "@/i18n/actions";
import { LOCALES, LOCALE_LABEL, type Locale } from "@/i18n/config";

/** Compact language picker: shows the language code, and the native list with full names opens on click. */
export function LangSwitch({ locale, label }: { locale: Locale; label: string }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={setLocaleAction} className="relative flex items-center gap-1.5 rounded-full px-3 py-2 font-medium text-white/90 transition focus-within:outline-2 focus-within:outline-white hover:bg-white/10">
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
        <path d="M12 3a9 9 0 100 18 9 9 0 000-18zm0 0c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9m0-18C9.5 5.5 8.5 8.5 8.5 12s1 6.5 3.5 9M3.5 9h17M3.5 15h17" />
      </svg>
      <span aria-hidden className="text-sm uppercase">{locale}</span>
      <select name="lang" defaultValue={locale} title={label} aria-label={label}
        onChange={() => form.current?.requestSubmit()}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&>option]:text-slate-900">
        {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_LABEL[l]}</option>)}
      </select>
      <noscript><button className="relative ml-1 text-xs text-white">OK</button></noscript>
    </form>
  );
}
