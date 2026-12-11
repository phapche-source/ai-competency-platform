import Link from "next/link";
import { ExamError, myTheoryResults } from "@/lib/exam/theory";
import { loadFramework } from "@/lib/framework";
import { ResultCard } from "./result-card";

export const metadata = { title: "Kết quả của tôi · V-THRIVE" };

export default async function MyResults() {
  const fw = await loadFramework();
  const domains = fw.domains.map((d) => ({ code: d.code, vi: d.name.vi }));
  let results;
  try {
    results = await myTheoryResults();
  } catch (e) {
    return <p className="card text-red-700">{e instanceof ExamError ? e.message : "Không tải được kết quả."}</p>;
  }
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Kết quả của tôi</h1>
      {!results?.length ? (
        <p className="card text-slate-600">Bạn chưa có bài thi nào. <Link href="/thi" className="text-[var(--brand)] underline">Bắt đầu thi lý thuyết</Link></p>
      ) : results.map((r) => <ResultCard key={r.session_id} r={r} domains={domains} />)}
    </div>
  );
}
