"use client";
import { useT } from "@/i18n/client";
import { contentLang } from "@/i18n/config";
import { say, type Answer, type Content } from "@/lib/bank/content";

/** Shows one item of any type and collects an answer. Used by the composer preview; it never receives a key. */
export function ItemPlayer({ item, value, onChange, imageUrl }: { item: Omit<Content, "key" | "rationale">; value: Answer; onChange: (a: Answer) => void; imageUrl?: string | null }) {
  const { t, locale } = useT();
  const L = contentLang(locale);
  const { type, options } = item;
  const list = Array.isArray(options) ? options : [];
  const row = "flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 px-3 py-2";
  return (
    <div className="space-y-3 text-sm">
      {type === "fill_blank" ? null : <p className="whitespace-pre-line text-base">{say(item.stem, L)}</p>}
      {(type === "mcq" || type === "multi_select") && list.map((o) => {
        const on = value.selected?.includes(o.key) ?? false;
        return (
          <label key={o.key} className={row}>
            <input type={type === "mcq" ? "radio" : "checkbox"} name="play" checked={on} onChange={() => onChange({ selected: type === "mcq" ? [o.key] : on ? value.selected!.filter((x) => x !== o.key) : [...(value.selected ?? []), o.key] })} />
            <span><b>{o.key}.</b> {say(o.text, L)}</span>
          </label>
        );
      })}
      {type === "true_false" && list.map((o) => (
        <fieldset key={o.key} className="flex flex-wrap items-center gap-4 border-b border-slate-100 py-2">
          <legend className="float-left mr-auto">{say(o.text, L)}</legend>
          {[true, false].map((v) => (
            <label key={String(v)} className="flex gap-1"><input type="radio" name={`play-${o.key}`} checked={value.statements?.find((s) => s.id === o.key)?.value === v}
              onChange={() => onChange({ statements: [...(value.statements ?? []).filter((s) => s.id !== o.key), { id: o.key, value: v }] })} />{v ? t("acad.bk.true") : t("acad.bk.false")}</label>
          ))}
        </fieldset>
      ))}
      {type === "ordering" && (() => {
        const order = value.order ?? list.map((o) => o.key);
        const move = (i: number, by: number) => { const n = [...order]; [n[i], n[i + by]] = [n[i + by], n[i]]; onChange({ order: n }); };
        return (
          <ol className="space-y-2">
            {order.map((k, i) => {
              const text = say(list.find((o) => o.key === k)?.text, L);
              return (
                <li key={k} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"><b>{i + 1}.</b><span className="flex-1">{text}</span>
                  <button type="button" className="btn-ghost !px-2 !py-1" disabled={!i} aria-label={t("acad.bk.up", { x: text })} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="btn-ghost !px-2 !py-1" disabled={i === order.length - 1} aria-label={t("acad.bk.down", { x: text })} onClick={() => move(i, 1)}>↓</button>
                </li>
              );
            })}
          </ol>
        );
      })()}
      {type === "matching" && options && "left" in options && options.left.map((l) => (
        <label key={l.key} className="grid items-center gap-2 sm:grid-cols-2"><span>{say(l.text, L)}</span>
          <select className="input" value={value.pairs?.find((p) => p[0] === l.key)?.[1] ?? ""} onChange={(e) => onChange({ pairs: [...(value.pairs ?? []).filter((p) => p[0] !== l.key), ...(e.target.value ? [[l.key, e.target.value] as [string, string]] : [])] })}>
            <option value="">{t("acad.bk.choose")}</option>
            {options.right.map((r) => <option key={r.key} value={r.key}>{say(r.text, L)}</option>)}
          </select>
        </label>
      ))}
      {type === "fill_blank" && (() => {
        const [before, ...after] = say(item.stem, L).split(/_{3,}/);
        return <p className="text-base leading-10">{before}<input aria-label={t("acad.bk.blank")} className="input mx-1 inline-block !w-48" value={value.text ?? ""} onChange={(e) => onChange({ text: e.target.value })} />{after.join(" ")}</p>;
      })()}
      {type === "hotspot" && (imageUrl ? (
        <button type="button" className="relative block w-full cursor-crosshair" aria-label={t("acad.bk.pickPoint")} onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          onChange({ x: Math.round(((e.clientX - b.left) / b.width) * 1000) / 10, y: Math.round(((e.clientY - b.top) / b.height) * 1000) / 10 });
        }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived signed address */}
          <img src={imageUrl} alt="" className="w-full" />
          {value.x !== undefined && <span className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-red-600" style={{ left: `${value.x}%`, top: `${value.y}%` }} />}
        </button>
      ) : <p className="text-amber-800">{t("acad.bk.noImage")}</p>)}
      {!["mcq", "multi_select", "true_false", "ordering", "matching", "fill_blank", "hotspot"].includes(type) && (
        <textarea className="input" rows={6} aria-label={t("acad.bk.answer")} value={value.text ?? ""} onChange={(e) => onChange({ text: e.target.value })} />
      )}
    </div>
  );
}
