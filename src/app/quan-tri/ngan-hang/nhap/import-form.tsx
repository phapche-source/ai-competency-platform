"use client";
import { useActionState } from "react";
import { importAction, type ImportState } from "./actions";

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState | undefined, FormData>(importAction, undefined);
  const canCommit = state?.mode === "preview" && !state.error && (state.errors?.length ?? 0) === 0 && (state.summary?.total ?? 0) > 0;

  return (
    <form action={action} className="space-y-6">
      <div className="card grid gap-4 md:grid-cols-3">
        <label className="text-sm">Khung đối tượng
          <select name="population" className="input mt-1" defaultValue="F6">
            {["F1", "F2", "F3", "F4", "F5", "F6"].map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        <label className="text-sm">Loại đề
          <select name="stage" className="input mt-1" defaultValue="THEORY">
            <option value="THEORY">Lý thuyết (130 câu)</option>
            {["L1", "L2", "L3", "L4", "L5"].map((l) => <option key={l} value={l}>Thực hành {l}</option>)}
          </select>
        </label>
        <label className="text-sm">Tệp Excel (.xlsx)
          <input name="file" type="file" accept=".xlsx" required className="input mt-1" />
        </label>
        <div className="flex gap-3 md:col-span-3">
          <button className="btn-ghost" name="intent" value="preview" disabled={pending}>Kiểm tra tệp</button>
          <button className="btn" name="intent" value="commit" disabled={pending || !canCommit}>Nhập vào ngân hàng (DRAFT)</button>
          {pending && <span className="text-sm text-slate-500">Đang xử lý…</span>}
        </div>
        <p className="text-xs text-slate-500 md:col-span-3">Nút &quot;Nhập&quot; chỉ bật sau khi kiểm tra không còn lỗi. Câu đã có (trùng mã) được giữ nguyên, không ghi đè. Câu mới vào trạng thái DRAFT và phải qua phản biện trước khi dùng để thi.</p>
      </div>

      {state?.error && <p className="card border-red-200 text-sm text-red-700">{state.error}</p>}

      {state?.result && (
        <div className="card border-green-200 text-sm">
          <p className="font-semibold text-green-700">Đã nhập {state.result.inserted} câu.</p>
          {state.result.skippedExisting.length > 0 && <p>Bỏ qua {state.result.skippedExisting.length} câu đã có sẵn.</p>}
          {state.result.failed.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-red-700">{state.result.failed.map((f) => <li key={f.itemCode}>{f.itemCode}: {f.message}</li>)}</ul>
          )}
        </div>
      )}

      {state?.summary && (
        <div className="card space-y-3 text-sm">
          <p className="font-semibold">Đọc được {state.summary.total} câu</p>
          <Counts title="Độ khó" data={state.summary.byDifficulty} />
          <Counts title="Cấp độ" data={state.summary.byLevel} />
          <Counts title="Miền" data={state.summary.byDomain} />
          {state.skippedSheets && state.skippedSheets.length > 0 && (
            <p className="text-slate-500">Bỏ qua trang tính không phải câu hỏi: {state.skippedSheets.join(", ")}</p>
          )}
          {state.errors && state.errors.length > 0 && (
            <div>
              <p className="font-semibold text-red-700">{state.errors.length} lỗi</p>
              <ul className="list-disc pl-5 text-red-700">{state.errors.slice(0, 50).map((e, i) => <li key={i}>{e.sheet} dòng {e.row}: {e.message}</li>)}</ul>
            </div>
          )}
          {state.sample && (
            <table className="tbl">
              <thead><tr><th>Mã</th><th>Năng lực</th><th>Cấp</th><th>Độ khó</th><th>Câu hỏi</th></tr></thead>
              <tbody>{state.sample.map((s) => <tr key={s.itemCode}><td className="font-mono text-xs">{s.itemCode}</td><td>{s.competency}</td><td>L{s.level}</td><td>{s.difficulty}</td><td className="max-w-md truncate">{s.stem}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      )}
    </form>
  );
}

function Counts({ title, data }: { title: string; data: Record<string, number> }) {
  return (
    <p><span className="text-slate-500">{title}: </span>
      {Object.entries(data).sort().map(([k, v]) => <span key={k} className="badge mr-1">{k}: {v}</span>)}
    </p>
  );
}
