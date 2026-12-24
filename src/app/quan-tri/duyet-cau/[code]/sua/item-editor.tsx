"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { saveItemAction } from "./actions";
import { COGNITIVE, type Bilingual, type EditableItem } from "./shared";

export function ItemEditor({ initial, policies }: { initial: EditableItem; policies: { code: string; label: string }[] }) {
  const { t } = useT();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (patch: Partial<EditableItem>) => { setV((x) => ({ ...x, ...patch })); setMsg(null); };
  const setOption = (key: string, patch: Partial<EditableItem["options"][number]>) =>
    set({ options: v.options.map((o) => (o.key === key ? { ...o, ...patch } : o)) });

  return (
    <form className="space-y-4 text-sm" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await saveItemAction(v);
        if ("error" in r && r.error) setMsg({ ok: false, text: r.error });
        else if ("ok" in r && r.ok) { setV((x) => ({ ...x, revision: r.revision })); setMsg({ ok: true, text: r.ok }); }
      });
    }}>
      <section className="card"><Pair label={t("ops.itStem")} value={v.stem} onChange={(stem) => set({ stem })} rows={4} /></section>
      {v.options.map((o) => (
        <section key={o.key} className={`card space-y-2 ${v.correct === o.key ? "border-emerald-400" : ""}`}>
          <label className="flex items-center gap-2 font-semibold">
            <input type="radio" name="correct" checked={v.correct === o.key} onChange={() => set({ correct: o.key })} />
            {t("ops.itOption", { k: o.key })}{v.correct === o.key && <span className="font-normal text-emerald-700">{t("ops.itKey")}</span>}
          </label>
          <Pair label="" value={o.text} onChange={(text) => setOption(o.key, { text })} rows={2} />
          <label className="block">{t("ops.itWhy")}<textarea rows={2} className="input mt-1" value={o.why} onChange={(e) => setOption(o.key, { why: e.target.value })} /></label>
        </section>
      ))}
      <section className="card"><Pair label={t("ops.itRationale")} value={v.rationale} onChange={(rationale) => set({ rationale })} rows={3} /></section>
      <section className="card grid gap-3 sm:grid-cols-2">
        <label>{t("adm.difficulty")}
          <select className="input mt-1" required value={v.difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
            <option value="" />
            <option value="EASY">{t("adm.easy")}</option><option value="MEDIUM">{t("adm.medium")}</option><option value="HARD">{t("adm.hard")}</option>
          </select>
        </label>
        <label>{t("ops.itCognitive")}
          <select className="input mt-1" value={v.cognitive} onChange={(e) => set({ cognitive: e.target.value })}><option value="" />{COGNITIVE.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label>{t("ops.itLicense")}<input className="input mt-1" value={v.license} onChange={(e) => set({ license: e.target.value })} /></label>
        <label>{t("ops.itPolicy")}
          <select className="input mt-1" value={v.policy} onChange={(e) => set({ policy: e.target.value })}><option value="" />{policies.map((p) => <option key={p.code} value={p.code}>{p.label}</option>)}</select>
        </label>
      </section>
      {msg && <p className={`rounded px-3 py-2 ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
      <button className="btn" disabled={pending || !v.correct}>{pending ? t("ops.itSaving") : t("ops.itSave")}</button>
    </form>
  );
}

function Pair({ label, value, onChange, rows }: { label: string; value: Bilingual; onChange: (v: Bilingual) => void; rows: number }) {
  const { t } = useT();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(["vi", "en"] as const).map((l) => (
        <label key={l}>{label ? `${label} · ` : ""}{l === "vi" ? t("adm.rvVi") : "English"}
          <textarea rows={rows} className="input mt-1" value={value[l]} onChange={(e) => onChange({ ...value, [l]: e.target.value })} />
        </label>
      ))}
    </div>
  );
}
