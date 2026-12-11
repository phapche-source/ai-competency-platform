"use client";
import { useState, useTransition } from "react";
import { assembleAction, formStepAction } from "./actions";

export function AssembleButton({ blueprintId, blueprintCode }: { blueprintId: string; blueprintCode: string }) {
  const [letter, setLetter] = useState("A");
  const [out, setOut] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className="input !w-20" value={letter} onChange={(e) => setLetter(e.target.value)} aria-label="Mã đề">
        {["A", "B", "C", "D"].map((l) => <option key={l}>{l}</option>)}
      </select>
      <button className="btn" disabled={pending} onClick={() => start(async () => {
        const r = await assembleAction(blueprintId, blueprintCode, letter);
        if ("error" in r && r.error) { setOut(r.error); return; }
        const res = (r as unknown as { result: { selected_items: number; target_items: number; status: string } }).result;
        setOut(`Đã lắp ${res.selected_items}/${res.target_items} câu (${res.status === "COMPLETED" ? "đủ" : "thiếu câu, xem bảng ô ma trận"}).`);
      })}>{pending ? "Đang lắp đề…" : "Lắp đề tự động"}</button>
      {out && <span className="text-sm text-slate-700">{out}</span>}
    </div>
  );
}

export function FormStep({ formId, step, label, ghost }: { formId: string; step: "submit" | "approve" | "reject" | "seal"; label: string; ghost?: boolean }) {
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex items-center gap-2">
      <button className={ghost ? "btn-ghost !px-2 !py-1 text-xs" : "btn !px-2 !py-1 text-xs"} disabled={pending}
        onClick={() => start(async () => {
          const comment = step === "reject" ? window.prompt("Lý do không duyệt") ?? undefined : undefined;
          if (step === "reject" && !comment) return;
          const r = await formStepAction(formId, step, comment);
          setErr("error" in r && r.error ? r.error : null);
        })}>{pending ? "…" : label}</button>
      {err && <span className="text-xs text-red-700">{err}</span>}
    </span>
  );
}
