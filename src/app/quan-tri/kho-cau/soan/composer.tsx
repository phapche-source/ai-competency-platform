"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ItemPlayer } from "@/components/item-player";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { AUTO_TYPES, DIFFICULTIES, ITEM_TYPES, LISTED, type Answer, type Key, type Opt, type Options, type Region } from "@/lib/bank/content";
import { composeItem, tryAnswer, type Draft } from "../actions";

type Stim = { code: string; title: string; kind: string; url: string | null };
const blank = (key: string): Opt => ({ key, text: { vi: "", en: "" } });
/** An empty frame for each type, used when the author picks a type. */
function frame(type: string): { options: Options; key: Key } {
  if (type === "matching") return { options: { left: ["L1", "L2", "L3"].map(blank), right: ["R1", "R2", "R3"].map(blank) }, key: { pairs: [] } };
  if (type === "hotspot") return { options: { stimulus: "", regions: [] }, key: { correct: [] } };
  if (type === "fill_blank") return { options: null, key: { accepted: [] } };
  if (type === "true_false") return { options: ["1", "2", "3", "4"].map(blank), key: { statements: [] } };
  if (type === "ordering") return { options: ["a", "b", "c", "d"].map(blank), key: { correct_order: ["a", "b", "c", "d"] } };
  if (AUTO_TYPES.includes(type)) return { options: ["A", "B", "C", "D"].map(blank), key: { correct: [] } };
  return { options: null, key: { guide: "", criteria: [{ title: "", max: 5 }] } };
}

export function Composer({ initial, editable, competencies, stimuli }: { initial: Draft; editable: boolean; competencies: { value: string; label: string }[]; stimuli: Stim[] }) {
  const { t } = useT();
  const router = useRouter();
  const [d, setD] = useState<Draft>(() => (initial.options || Object.keys(initial.key).length || initial.id ? initial : { ...initial, ...frame(initial.type) }));
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [answer, setAnswer] = useState<Answer>({});
  const [mark, setMark] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<Draft>) => { setD((x) => ({ ...x, ...p })); setMark(null); };
  const list = Array.isArray(d.options) ? d.options : [], k = d.key;
  const pairs = d.options && "left" in d.options ? d.options : null, spot = d.options && "regions" in d.options ? d.options : null;
  const image = spot ? stimuli.find((s) => s.code === spot.stimulus)?.url ?? null : null;
  const nextKey = (keys: string[], sample: string) => { let i = keys.length; const make = (n: number) => (/\d/.test(sample) ? sample.replace(/\d+/, String(n + 1)) : String.fromCharCode((sample === "a" ? 97 : 65) + n)); while (keys.includes(make(i))) i++; return make(i); };
  const label = (key: MessageKey, node: React.ReactNode, cls = "") => <label className={`block text-sm ${cls}`}>{t(key)}{node}</label>;

  const optionRow = (o: Opt, i: number, all: Opt[], save: (o: Opt[]) => void, mark?: React.ReactNode) => (
    <div key={o.key} className="grid items-center gap-2 sm:grid-cols-[auto_auto_1fr_1fr_auto]">
      {mark ?? <span />}<b className="w-6 text-sm">{o.key}</b>
      <input className="input" aria-label={`${o.key} ${t("acad.gl.vi")}`} placeholder={t("acad.gl.vi")} value={o.text.vi ?? ""} onChange={(e) => save(all.map((x, n) => (n === i ? { ...x, text: { ...x.text, vi: e.target.value } } : x)))} />
      <input className="input" aria-label={`${o.key} ${t("acad.gl.en")}`} placeholder={t("acad.gl.en")} value={o.text.en ?? ""} onChange={(e) => save(all.map((x, n) => (n === i ? { ...x, text: { ...x.text, en: e.target.value } } : x)))} />
      <button type="button" className="text-xs text-red-700 underline" onClick={() => save(all.filter((_, n) => n !== i))}>{t("acad.bk.remove")}</button>
    </div>
  );

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <form className="card space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await composeItem(d).catch(() => ({ error: t("common.error") }) as { error: string }); setMsg(r); if ("code" in r && r.code) router.replace(`/quan-tri/kho-cau/soan?code=${encodeURIComponent(r.code)}`); }); }}>
        <fieldset disabled={!editable || pending} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {label("acad.bk.type", <select name="type" className="input mt-1" value={d.type} disabled={!!d.id} onChange={(e) => { set({ type: e.target.value, ...frame(e.target.value) }); setAnswer({}); }}>{ITEM_TYPES.map((x) => <option key={x} value={x}>{t(`acad.type.${x}` as MessageKey)}</option>)}</select>, "sm:col-span-2")}
            {label("adm.population", <select name="f" className="input mt-1" value={d.f} disabled={!!d.id} onChange={(e) => set({ f: e.target.value })}>{["F1", "F2", "F3", "F4", "F5", "F6"].map((x) => <option key={x}>{x}</option>)}</select>)}
            {label("acad.level", <select name="l" className="input mt-1" value={d.l} onChange={(e) => set({ l: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((x) => <option key={x} value={x}>L{x}</option>)}</select>)}
            {label("acad.competency", <select name="c" className="input mt-1" value={d.c} disabled={!!d.id} onChange={(e) => set({ c: e.target.value })}>{competencies.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select>)}
            {label("acad.bk.difficulty", <select name="d" className="input mt-1" value={d.d} onChange={(e) => set({ d: e.target.value })}><option value="">—</option>{DIFFICULTIES.map((x) => <option key={x} value={x}>{t(`acad.diff.${x}` as MessageKey)}</option>)}</select>)}
            {label("acad.bk.stimulus", <select name="stimulus" className="input mt-1" value={d.stimulus} onChange={(e) => set({ stimulus: e.target.value })}><option value="">—</option>{d.stimulus && !stimuli.some((s) => s.code === d.stimulus) && <option>{d.stimulus}</option>}{stimuli.map((s) => <option key={s.code} value={s.code}>{s.title}</option>)}</select>)}
            {label("acad.bk.seconds", <input name="seconds" type="number" min={5} max={7200} className="input mt-1" value={d.seconds} onChange={(e) => set({ seconds: e.target.value })} />)}
          </div>
          {label("acad.bk.stemVi", <textarea name="stem_vi" required rows={4} className="input mt-1" value={d.stem.vi} onChange={(e) => set({ stem: { ...d.stem, vi: e.target.value } })} />)}
          {d.type === "fill_blank" && <p className="text-xs text-slate-500">{t("acad.bk.blankHint")}</p>}
          {label("acad.bk.stemEn", <textarea name="stem_en" rows={2} className="input mt-1" value={d.stem.en} onChange={(e) => set({ stem: { ...d.stem, en: e.target.value } })} />)}

          {LISTED.includes(d.type) && (
            <div className="space-y-2"><p className="text-sm font-medium">{t(d.type === "ordering" ? "acad.bk.steps" : d.type === "true_false" ? "acad.bk.statements" : "acad.bk.options")}</p>
              {list.map((o, i) => optionRow(o, i, list, (options) => set({ options }), d.type === "ordering" ? undefined : d.type === "true_false"
                ? <select aria-label={t("acad.bk.isKey", { x: o.key })} className="input !w-24" value={String(k.statements?.find((s) => String(s.id) === o.key)?.value ?? "")} onChange={(e) => set({ key: { statements: [...(k.statements ?? []).filter((s) => String(s.id) !== o.key), { id: o.key, value: e.target.value === "true" }] } })}><option value="" disabled>—</option><option value="true">{t("acad.bk.true")}</option><option value="false">{t("acad.bk.false")}</option></select>
                : <input type={d.type === "mcq" ? "radio" : "checkbox"} name="right" aria-label={t("acad.bk.isKey", { x: o.key })} checked={k.correct?.includes(o.key) ?? false} onChange={() => set({ key: { ...k, correct: d.type === "mcq" ? [o.key] : k.correct?.includes(o.key) ? k.correct.filter((x) => x !== o.key) : [...(k.correct ?? []), o.key] } })} />))}
              <button type="button" className="text-xs underline" onClick={() => set({ options: [...list, blank(nextKey(list.map((o) => o.key), list[0]?.key ?? "A"))] })}>{t("acad.add")}</button>
              {d.type === "ordering" && label("acad.bk.order", <input name="order" className="input mt-1" value={(k.correct_order ?? []).join(", ")} onChange={(e) => set({ key: { correct_order: e.target.value.split(/[,\s]+/).filter(Boolean) } })} />)}
            </div>
          )}
          {pairs && (
            <div className="space-y-3">
              {(["left", "right"] as const).map((side) => (
                <div key={side} className="space-y-2"><p className="text-sm font-medium">{t(`acad.bk.${side}`)}</p>
                  {pairs[side].map((o, i) => optionRow(o, i, pairs[side], (x) => set({ options: { ...pairs, [side]: x } })))}
                  <button type="button" className="text-xs underline" onClick={() => set({ options: { ...pairs, [side]: [...pairs[side], blank(nextKey(pairs[side].map((o) => o.key), side === "left" ? "L1" : "R1"))] } })}>{t("acad.add")}</button>
                </div>
              ))}
              <p className="text-sm font-medium">{t("acad.bk.pairs")}</p>
              {pairs.left.map((l) => <label key={l.key} className="flex items-center gap-2 text-sm"><b className="w-8">{l.key}</b><select aria-label={t("acad.bk.isKey", { x: l.key })} className="input" value={k.pairs?.find((p) => p[0] === l.key)?.[1] ?? ""} onChange={(e) => set({ key: { pairs: [...(k.pairs ?? []).filter((p) => p[0] !== l.key), [l.key, e.target.value]] } })}><option value="" disabled>—</option>{pairs.right.map((r) => <option key={r.key} value={r.key}>{r.key} {r.text.vi}</option>)}</select></label>)}
            </div>
          )}
          {d.type === "fill_blank" && label("acad.bk.accepted", <textarea name="accepted" rows={3} className="input mt-1" value={(k.accepted ?? k.correct ?? []).join("\n")} onChange={(e) => { const a = e.target.value.split("\n"); set({ key: { accepted: a, correct: a.slice(0, 1) } }); }} />)}
          {spot && (
            <div className="space-y-2">
              {label("acad.bk.image", <select name="image" className="input mt-1" value={spot.stimulus} onChange={(e) => set({ options: { ...spot, stimulus: e.target.value } })}><option value="">—</option>{stimuli.filter((s) => s.kind === "IMAGE").map((s) => <option key={s.code} value={s.code}>{s.title}</option>)}</select>)}
              <p className="text-xs text-slate-500">{t("acad.bk.regionHint")}</p>
              {spot.regions.map((r, i) => (
                <div key={r.key} className="flex flex-wrap items-center gap-2 text-sm">
                  <label className="flex gap-1"><input type="checkbox" checked={k.correct?.includes(r.key) ?? false} onChange={() => set({ key: { correct: k.correct?.includes(r.key) ? k.correct.filter((x) => x !== r.key) : [...(k.correct ?? []), r.key] } })} />{t("acad.bk.isKey", { x: r.key })}</label>
                  {(["x", "y", "w", "h"] as const).map((a) => <label key={a}>{a.toUpperCase()} <input type="number" min={0} max={100} step={0.1} className="input !w-20" aria-label={`${r.key} ${a}`} value={r[a]} onChange={(e) => set({ options: { ...spot, regions: spot.regions.map((z, n): Region => (n === i ? { ...z, [a]: Number(e.target.value) } : z)) } })} /></label>)}
                  <button type="button" className="text-xs text-red-700 underline" onClick={() => set({ options: { ...spot, regions: spot.regions.filter((_, n) => n !== i) } })}>{t("acad.bk.remove")}</button>
                </div>
              ))}
              <button type="button" className="text-xs underline" onClick={() => set({ options: { ...spot, regions: [...spot.regions, { key: nextKey(spot.regions.map((r) => r.key), "A"), x: 40, y: 40, w: 20, h: 20 }] } })}>{t("acad.bk.addRegion")}</button>
            </div>
          )}
          {!AUTO_TYPES.includes(d.type) && (
            <div className="space-y-2">
              {label("acad.bk.guide", <textarea name="guide" rows={3} className="input mt-1" value={k.guide ?? ""} onChange={(e) => set({ key: { ...k, guide: e.target.value } })} />)}
              <p className="text-sm font-medium">{t("acad.bk.criteria")}</p>
              {(k.criteria ?? []).map((c, i) => (
                <div key={i} className="flex gap-2">
                  <input className="input" aria-label={t("acad.bk.criterion")} placeholder={t("acad.bk.criterion")} value={c.title} onChange={(e) => set({ key: { ...k, criteria: k.criteria!.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)) } })} />
                  <input className="input !w-24" type="number" min={0.5} step={0.5} aria-label={t("acad.bk.points")} value={c.max} onChange={(e) => set({ key: { ...k, criteria: k.criteria!.map((x, n) => (n === i ? { ...x, max: Number(e.target.value) } : x)) } })} />
                  <button type="button" className="text-xs text-red-700 underline" onClick={() => set({ key: { ...k, criteria: k.criteria!.filter((_, n) => n !== i) } })}>{t("acad.bk.remove")}</button>
                </div>
              ))}
              <button type="button" className="text-xs underline" onClick={() => set({ key: { ...k, criteria: [...(k.criteria ?? []), { title: "", max: 5 }] } })}>{t("acad.add")}</button>
            </div>
          )}
          {label("acad.bk.rationale", <textarea name="rationale" rows={3} className="input mt-1" value={d.rationale.vi} onChange={(e) => set({ rationale: { ...d.rationale, vi: e.target.value } })} />)}
          {label("acad.bk.license", <input name="license" className="input mt-1" value={d.license} onChange={(e) => set({ license: e.target.value })} />)}
          <button className="btn">{pending ? t("desk.working") : t("acad.bk.saveDraft")}</button>
        </fieldset>
        {!editable && <p className="text-sm text-amber-800">{t("acad.bk.readOnly")}</p>}
        {msg && <p role="status" className={`rounded-lg px-3 py-2 text-sm ${msg.error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{msg.error ?? msg.ok}</p>}
      </form>
      <section className="card space-y-4 self-start xl:sticky xl:top-4" aria-label={t("acad.bk.preview")}>
        <h2 className="font-semibold">{t("acad.bk.preview")}</h2>
        <ItemPlayer item={{ type: d.type, stem: d.stem, options: d.options }} value={answer} onChange={(a) => { setAnswer(a); setMark(null); }} imageUrl={image} />
        {AUTO_TYPES.includes(d.type) && <button type="button" className="btn-ghost" disabled={pending} onClick={() => start(async () => { const r = await tryAnswer(d.type, d.options, d.key, d.type === "ordering" && !answer.order ? { order: list.map((o) => o.key) } : answer); setMark(r.error ?? (r.data ? t("acad.bk.isRight") : t("acad.bk.isWrong"))); })}>{t("acad.bk.try")}</button>}
        {mark && <p role="status" className="text-sm font-medium">{mark}</p>}
      </section>
    </div>
  );
}
