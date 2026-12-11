import Link from "next/link";
import { notFound } from "next/navigation";
import { ExamError, myTheoryResults } from "@/lib/exam/theory";
import { loadFramework } from "@/lib/framework";
import { ResultCard } from "@/app/ket-qua/result-card";

export const metadata = { title: "Kết quả thi lý thuyết · V-THRIVE" };

export default async function SessionResult({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const fw = await loadFramework();
  let r;
  try {
    r = (await myTheoryResults()).find((x) => x.session_id === sessionId);
  } catch (e) {
    return <p className="card text-red-700">{e instanceof ExamError ? e.message : "Không tải được kết quả."}</p>;
  }
  if (!r) notFound();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Bạn đã nộp bài thi lý thuyết</h1>
      <ResultCard r={r} detailed domains={fw.domains.map((d) => ({ code: d.code, vi: d.name.vi }))} />
      <Link href="/ket-qua" className="btn-ghost">Tất cả kết quả của tôi</Link>
    </div>
  );
}
