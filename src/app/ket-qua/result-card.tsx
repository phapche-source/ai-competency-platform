import Link from "next/link";
import type { TheoryResult } from "@/lib/exam/theory";

type DomainName = { code: string; vi: string };

export function ResultCard({ r, domains, detailed = false }: { r: TheoryResult; domains: DomainName[]; detailed?: boolean }) {
  const pct = r.max_score ? Math.round((r.raw_score / r.max_score) * 100) : 0;
  const eligible = r.eligible ?? Boolean(r.max_practical_level);
  const scaled = r.scaled_score != null && r.max_score !== 130 ? Number(r.scaled_score) : null;
  return (
    <div className="card space-y-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="badge">{r.population}</span>
        {r.test_only && <span className="badge !bg-amber-100 !text-amber-800">Thi thử</span>}
        <span className="text-sm text-slate-500">{r.submitted_at ? new Date(r.submitted_at).toLocaleString("vi-VN") : ""}</span>
        {!detailed && <Link href={`/thi/${r.session_id}/ket-qua`} className="ml-auto text-sm text-[var(--brand)] underline">Chi tiết</Link>}
      </div>
      <div className="flex flex-wrap items-end gap-8">
        <div>
          <p className="text-xs uppercase text-slate-500">Điểm lý thuyết (M)</p>
          <p className="text-4xl font-bold">{r.raw_score}<span className="text-lg text-slate-400">/{r.max_score}</span></p>
          <p className="text-sm text-slate-500">{pct}% số câu đúng{scaled != null ? ` · quy đổi M = ${scaled.toFixed(1)}/130` : ""}</p>
        </div>
        <div className={`rounded-lg px-4 py-3 ${eligible ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
          <p className="text-xs uppercase">Thi thực hành</p>
          <p className="text-lg font-semibold">{eligible ? `Được dự thi đến cấp ${r.max_practical_level}` : "Chưa đủ điều kiện (cần M ≥ 40)"}</p>
          {eligible && r.selectable_levels?.length ? <p className="text-xs">Có thể chọn: {r.selectable_levels.join(", ")}</p> : null}
        </div>
      </div>
      {detailed && r.by_domain && (
        <div>
          <p className="mb-2 text-sm font-semibold">Kết quả theo miền năng lực</p>
          <div className="space-y-2">
            {domains.map((d) => {
              const v = r.by_domain?.[d.code];
              if (!v) return null;
              const p = v.total ? Math.round((v.correct / v.total) * 100) : 0;
              return (
                <div key={d.code} className="grid grid-cols-[48px_1fr_80px] items-center gap-3 text-sm">
                  <span className="font-medium">{d.code}</span>
                  <div className="h-2 rounded-full bg-slate-100" title={d.vi}>
                    <div className="h-2 rounded-full bg-[var(--brand)]" style={{ width: `${p}%` }} />
                  </div>
                  <span className="text-right text-slate-600">{v.correct}/{v.total}</span>
                  <span />
                  <span className="-mt-1 text-xs text-slate-500">{d.vi}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">Kết quả theo miền giúp bạn biết năng lực nào cần bổ sung trước khi thi thực hành. Đây là kết quả tạm thời cho đến khi Hội đồng thi công bố chính thức.</p>
        </div>
      )}
    </div>
  );
}
