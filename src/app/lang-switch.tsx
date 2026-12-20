"use client";
import { useRef } from "react";
import { setLocaleAction } from "@/i18n/actions";
import { LOCALES, LOCALE_LABEL, type Locale } from "@/i18n/config";

export function LangSwitch({ locale, label }: { locale: Locale; label: string }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={setLocaleAction} className="flex items-center" aria-label={label}>
      <label className="sr-only" htmlFor="lang-select">{label}</label>
      <span aria-hidden className="mr-1 text-white/80">🌐</span>
      <select id="lang-select" name="lang" defaultValue={locale} title={label}
        onChange={() => form.current?.requestSubmit()}
        className="rounded border border-white/30 bg-transparent px-1.5 py-1 text-xs font-semibold text-white [&>option]:text-slate-900">
        {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_LABEL[l]}</option>)}
      </select>
      <noscript><button className="ml-1 text-xs text-white">OK</button></noscript>
    </form>
  );
}
