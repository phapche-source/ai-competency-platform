"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { proposeLevel, type LevelSpec, type Part } from "../actions";
import { DOMAINS } from "../shared";

export function LevelEditor({ level, spec, types }: { level: string; spec: LevelSpec; types: { value: string; label: string; en: string }[] }) {
  const { t } = useT();
  const [s, setS] = useState(spec);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const part = (i: number, p: Partial<Part>) => setS({ ...s, parts: s.parts.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  const num = (v: string) => (v === "" ? null : Number(v));
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => setMsg(await proposeLevel(level, s, reason).catch(() => ({ error: t("common.error") })))); }}>
      <label className="block">{t("acad.nameVi")}<input name="title_vi" required className="input mt-1" value={s.title_vi} onChange={(e) => setS({ ...s, title_vi: e.target.value })} /></label>
      <label className="block">{t("acad.cfg.k.duration")}<input name="duration" className="input mt-1" value={s.duration ?? ""} onChange={(e) => setS({ ...s, duration: e.target.value })} /></label>
      <div className="grid grid-cols-3 gap-2">
        <label>{t("acad.cfg.k.total")}<input name="total" type="number" min={0} step={0.5} className="input mt-1" value={s.total ?? ""} onChange={(e) => setS({ ...s, total: num(e.target.value) })} /></label>
        <label>{t("acad.cfg.k.part1")}<input name="part1" type="number" min={0} step={0.5} className="input mt-1" value={s.part1 ?? ""} onChange={(e) => setS({ ...s, part1: num(e.target.value) })} /></label>
        <label>{t("acad.cfg.k.pass")}<input name="pass" type="number" min={1} max={100} required className="input mt-1" value={s.pass} onChange={(e) => setS({ ...s, pass: Number(e.target.value) })} /></label>
      </div>
      <label className="block">{t("acad.cfg.k.topics")}<textarea name="topics" rows={2} className="input mt-1" value={s.topics ?? ""} onChange={(e) => setS({ ...s, topics: e.target.value || null })} /></label>
      {s.parts.map((p, i) => (
        <fieldset key={i} className="space-y-2 rounded-lg border border-slate-200 p-3"><legend className="px-1 text-xs">{t("acad.cfg.part")} {i + 1}</legend>
          <select aria-label={t("acad.cfg.part")} className="input" value={p.type} onChange={(e) => { const x = types.find((y) => y.value === e.target.value)!; part(i, { type: x.value, title_vi: x.label, title_en: x.en }); }}>{types.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
          <div className="flex flex-wrap items-center gap-3"><label>{t("acad.cfg.count")} <input type="number" min={1} max={99} className="input !w-20" value={p.n} onChange={(e) => part(i, { n: Number(e.target.value) })} /></label><label>{t("acad.cfg.marks")} <input type="number" min={0} step={0.5} className="input !w-20" value={p.marks ?? ""} onChange={(e) => part(i, { marks: num(e.target.value) })} /></label></div>
          <div className="flex flex-wrap gap-2">{DOMAINS.map((d) => { const on = p.domains?.includes(d) ?? false; return <label key={d} className="flex gap-1"><input type="checkbox" checked={on} onChange={() => { const next = on ? p.domains!.filter((x) => x !== d) : [...(p.domains ?? []), d].sort(); part(i, { domains: next.length ? next : null }); }} />{d}</label>; })}</div>
          <button type="button" className="text-xs text-red-700 underline" onClick={() => setS({ ...s, parts: s.parts.filter((_, n) => n !== i) })}>{t("acad.bk.remove")}</button>
        </fieldset>
      ))}
      <button type="button" className="text-xs underline" onClick={() => setS({ ...s, parts: [...s.parts, { type: types[0].value, title_vi: types[0].label, title_en: types[0].en, n: 1, domains: null, marks: null }] })}>{t("acad.add")}</button>
      <label className="block">{t("desk.reason")}<textarea name="reason" required rows={2} className="input mt-1" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      {msg && <p role="status" className={msg.error ? "text-red-700" : "text-emerald-800"}>{msg.error ?? msg.ok}</p>}
      <button className="btn" disabled={pending}>{pending ? t("desk.working") : t("acad.cfg.send")}</button>
    </form>
  );
}
