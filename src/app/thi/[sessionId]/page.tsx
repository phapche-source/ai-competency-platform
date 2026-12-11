import { notFound, redirect } from "next/navigation";
import { ExamError, loadSession } from "@/lib/exam/theory";
import { ExamRunner } from "./exam-runner";

export const metadata = { title: "Đang làm bài · V-THRIVE" };

export default async function ExamPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) notFound();
  let session;
  try {
    session = await loadSession(sessionId);
  } catch (e) {
    return <p className="card text-red-700">{e instanceof ExamError ? e.message : "Không mở được bài thi."}</p>;
  }
  if (!session) notFound();
  if (session.submitted_at || /SUBMITTED|SCORED|COMPLETED/i.test(session.status)) redirect(`/thi/${sessionId}/ket-qua`);
  return <ExamRunner session={session} serverNow={Date.now()} />;
}
