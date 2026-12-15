import { setLocaleAction } from "@/i18n/actions";
import { LOCALES, LOCALE_LABEL, type Locale } from "@/i18n/config";

export function LangSwitch({ locale, label }: { locale: Locale; label: string }) {
  return (
    <form action={setLocaleAction} className="flex items-center gap-1" aria-label={label}>
      {LOCALES.map((l) => (
        <button key={l} name="lang" value={l} aria-pressed={l === locale} title={LOCALE_LABEL[l]}
          className={`rounded px-2 py-1 text-xs font-semibold uppercase ${l === locale ? "bg-[var(--brand)] text-white" : "text-slate-500 hover:bg-slate-100"}`}>
          {l}
        </button>
      ))}
    </form>
  );
}
