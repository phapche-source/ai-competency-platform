import { notFound, redirect } from "next/navigation";
import { getT, examErrorText } from "@/i18n/server";
import { loadSession } from "@/lib/exam/theory";
import { ProctoredExam } from "./proctored-exam";
import { checkinIdentity } from "@/lib/candidate/profile";

export async function generateMetadata() {
  return { title: `${(await getT()).t("exam.title")} · V-THRIVE` };
}

export default async function ExamPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) notFound();
  let session;
  try {
    session = await loadSession(sessionId);
  } catch (e) {
    return <p className="card text-red-700">{await examErrorText(e, "exam.errOpen")}</p>;
  }
  if (!session) notFound();
  if (session.submitted_at || /SUBMITTED|SCORED|COMPLETED/i.test(session.status)) redirect(`/thi/${sessionId}/ket-qua`);
  return <ProctoredExam session={session} serverNow={Date.now()} identity={await checkinIdentity()} />;
}
