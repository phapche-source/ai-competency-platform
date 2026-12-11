"use client";
import { useState, useTransition } from "react";
import { sendToReviewAction } from "./actions";

export function SendDrafts({ codes }: { codes: string[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  return (
    <div className="card space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm">Gửi {codes.length} câu nháp trên trang này sang bước thẩm định chuyên môn. Chỉ người soạn hoặc người có vai trò ITEM_AUTHOR mới gửi được.</p>
        <button className="btn ml-auto" disabled={pending} onClick={() => start(async () => {
          const r = await sendToReviewAction(codes);
          if ("error" in r) { setMsg(r.error ?? null); return; }
          setMsg(`Đã gửi ${r.sent} câu.`); setFailed(r.failed);
        })}>{pending ? "Đang gửi…" : "Gửi thẩm định"}</button>
      </div>
      {msg && <p className="text-sm text-slate-700">{msg}</p>}
      {failed.length > 0 && <details className="text-xs text-red-700"><summary>{failed.length} câu chưa gửi được</summary><ul>{failed.map((f) => <li key={f}>{f}</li>)}</ul></details>}
    </div>
  );
}
