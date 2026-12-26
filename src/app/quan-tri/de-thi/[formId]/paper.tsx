"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";

type Text = { vi?: string; en?: string } | null;
export type PreviewItem = {
  position: number; item_code: string; domain: string; competency: string | null; level: number; type: string; status: string;
  stem: Text; options: { key: string; text: Text }[] | null; correct: string[] | null;
};

/** The whole paper in the order it was assembled, in Vietnamese or English, with or without the key. */
export function Paper({ items }: { items: PreviewItem[] }) {
  const { t, locale } = useT();
  const [lang, setLang] = useState<"vi" | "en">(locale === "vi" ? "vi" : "en");
  const [key, setKey] = useState(false);
  const text = (v: Text) => v?.[lang]?.trim() || t("fp.noText");
  return (
    <div className="space-y-3">
      <div className="sticky top-2 z-10 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white/95 p-2">
        {(["vi", "en"] as const).map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={`rounded-lg px-3 py-1.5 text-sm ${lang === l ? "bg-[var(--sky)] font-semibold text-[var(--blue)]" : "text-slate-600"}`}>{l === "vi" ? "Tiếng Việt" : "English"}</button>
        ))}
        <button type="button" className="btn-ghost ml-auto !py-1.5" onClick={() => setKey(!key)}>{t(key ? "fp.hideKey" : "fp.showKey")}</button>
      </div>
      <ol className="space-y-3">
        {items.map((i) => (
          <li key={i.item_code} className="card !p-4 text-sm">
            <p className="mb-1 text-xs text-slate-500">{i.item_code} · {i.competency ?? i.domain} · L{i.level} · {i.status}</p>
            <p className="whitespace-pre-line font-medium">{i.position}. {text(i.stem)}</p>
            <ul className="mt-2 space-y-1">
              {(i.options ?? []).map((o) => {
                const right = key && i.correct?.includes(o.key);
                return <li key={o.key} className={`rounded px-2 py-1 ${right ? "bg-emerald-50 font-medium text-emerald-800" : ""}`}><b>{o.key}.</b> {text(o.text)}{right ? " ✓" : ""}</li>;
              })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
