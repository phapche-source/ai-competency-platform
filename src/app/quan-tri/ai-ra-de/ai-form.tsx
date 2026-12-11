"use client";
import { useActionState, useState, useTransition } from "react";
import { generateAction, saveGeneratedAction, type GenerateState } from "./actions";

type Opt = { code: string; name: string };

export function AiAuthoringForm({ populations, competencies, levels }: { populations: Opt[]; competencies: Opt[]; levels: { order: number; code: string; name: string }[] }) {
  const [state, action, pending] = useActionState<GenerateState | undefined, FormData>(generateAction, undefined);
  const [picked, setPicked] = useState<Record<number, boolean>>({});
  const [saveState, setSaveState] = useState<GenerateState | null>(null);
  const [saving, startSave] = useTransition();
  const items = state?.items ?? [];

  const save = () => {
    const chosen = items.filter((_, i) => picked[i]);
    if (!state?.spec || chosen.length === 0) return;
    startSave(async () => setSaveState(await saveGeneratedAction(JSON.stringify({ spec: state.spec, items: chosen }))));
  };

  return (
    <div className="space-y-6">
      <form action={(fd) => { setPicked({}); setSaveState(null); action(fd); }} className="card grid gap-4 md:grid-cols-3">
        <label className="text-sm">Khung đối tượng
          <select name="population" className="input mt-1" defaultValue={state?.spec?.population ?? "F6"}>
            {populations.map((p) => <option key={p.code} value={p.code}>{p.code} · {p.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Năng lực
          <select name="competency" className="input mt-1" defaultValue={state?.spec?.competency ?? "D1.1"}>
            {competencies.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Cấp độ
          <select name="level" className="input mt-1" defaultValue={state?.spec?.level ?? 1}>
            {levels.map((l) => <option key={l.order} value={l.order}>{l.code} · {l.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Độ khó
          <select name="difficulty" className="input mt-1" defaultValue={state?.spec?.difficulty ?? "EASY"}>
            <option value="EASY">Dễ</option><option value="MEDIUM">Trung bình</option><option value="HARD">Khó</option>
          </select>
        </label>
        <label className="text-sm">Số câu (1–5)
          <input name="count" type="number" min={1} max={5} defaultValue={state?.spec?.count ?? 3} className="input mt-1" />
        </label>
        <label className="text-sm md:col-span-3">Hướng dẫn thêm cho AI (không bắt buộc)
          <textarea name="instruction" rows={2} className="input mt-1" placeholder="Ví dụ: tình huống ở trường THPT công lập; tập trung vào kiểm chứng nguồn" defaultValue={state?.spec?.instruction ?? ""} />
        </label>
        <div className="md:col-span-3">
          <button className="btn" disabled={pending}>{pending ? "AI đang soạn… (có thể mất 1–2 phút)" : "Soạn câu nháp bằng AI"}</button>
        </div>
      </form>

      {state?.error && <p className="card border-red-200 text-sm text-red-700">{state.error}</p>}
      {state?.cell && (
        <p className="text-sm text-slate-600">Ô này: một đề cần <b>{state.cell.formNeeds}</b> câu; ngân hàng đang có <b>{state.cell.bankHas}</b> câu (mọi trạng thái).</p>
      )}

      {items.map((it, i) => {
        const flags = it.self_check;
        const ok = flags.single_best_answer && flags.fits_level && flags.fits_population_context && flags.no_brand_dependency;
        return (
          <div key={i} className={`card space-y-3 ${picked[i] ? "border-[var(--brand)]" : ""}`}>
            <label className="flex items-start gap-3">
              <input type="checkbox" className="mt-1" checked={!!picked[i]} onChange={(e) => setPicked({ ...picked, [i]: e.target.checked })} />
              <div className="space-y-1">
                <p className="font-medium">{it.stem_vi}</p>
                <p className="text-sm text-slate-500">{it.stem_en}</p>
              </div>
            </label>
            <ul className="space-y-1 text-sm">
              {it.options.map((o) => (
                <li key={o.key} className={o.key === it.correct ? "font-semibold text-green-700" : ""}>
                  {o.key}. {o.text_vi} <span className="text-slate-400">/ {o.text_en}</span>
                  <div className="text-xs font-normal text-slate-500">{o.why_en}</div>
                </li>
              ))}
            </ul>
            <p className="text-sm"><span className="text-slate-500">Giải thích:</span> {it.rationale_vi}</p>
            <p className="text-xs">
              <span className="badge mr-1">{it.cognitive_demand}</span>
              <span className={`badge ${ok ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>AI tự kiểm: {ok ? "đạt" : "cần xem kỹ"}</span>
              {flags.notes && <span className="ml-2 text-slate-500">{flags.notes}</span>}
            </p>
          </div>
        );
      })}

      {items.length > 0 && (
        <div className="flex items-center gap-3">
          <button className="btn" onClick={save} disabled={saving || !Object.values(picked).some(Boolean)}>
            {saving ? "Đang lưu…" : `Lưu ${Object.values(picked).filter(Boolean).length} câu đã chọn vào ngân hàng (DRAFT)`}
          </button>
          {saveState?.saved && <span className="text-sm text-green-700">Đã lưu {saveState.saved.codes.length} câu.{saveState.saved.failed.length > 0 && ` Lỗi: ${saveState.saved.failed.join("; ")}`}</span>}
          {saveState?.error && <span className="text-sm text-red-700">{saveState.error}</span>}
        </div>
      )}
    </div>
  );
}
