import Link from "next/link";
import { theoryCoverage } from "@/lib/bank/coverage";

export default async function Page() {
  const rows = await theoryCoverage();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Tổng quan ngân hàng câu hỏi lý thuyết</h1>
      <p className="text-sm text-slate-600">So với Blueprint lý thuyết: mỗi khung cần 130 câu cho một đề (42 Dễ / 50 Trung bình / 38 Khó; L1 50 câu, L2–L5 mỗi cấp 20 câu).</p>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Khung</th><th>Blueprint</th><th>Đã có / cần</th><th>Dễ</th><th>Trung bình</th><th>Khó</th><th>Sẵn sàng thi (ACTIVE)</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.population}>
                <td><Link className="font-medium text-[var(--brand)]" href={`/quan-tri/ngan-hang?f=${r.population}`}>{r.population}</Link></td>
                <td className="text-xs">{r.blueprint ?? <span className="text-red-600">chưa có</span>}</td>
                <td className={r.total >= r.target ? "text-green-700" : "text-amber-700"}>{r.total} / {r.target}</td>
                {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                  <td key={d} className={r.byDifficulty[d].have >= r.byDifficulty[d].need ? "text-green-700" : "text-amber-700"}>
                    {r.byDifficulty[d].have} / {r.byDifficulty[d].need}
                  </td>
                ))}
                <td>{r.ready}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
