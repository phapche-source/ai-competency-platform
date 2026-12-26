import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getT, examErrorText } from "@/i18n/server";
import { openTheory } from "@/lib/exam/open-session";
import { getSessionUser } from "@/lib/auth";
import { ProctoredExam } from "./proctored-exam";
import { checkinIdentity } from "@/lib/candidate/profile";

export async function generateMetadata() {
  return { title: `${(await getT()).t("exam.title")} · V-THRIVE` };
}

export default async function ExamPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) notFound();
  const user = getSessionUser();
  let session;
  try {
    session = await openTheory(sessionId);
  } catch (e) {
    return <p className="card text-red-700">{await examErrorText(e, "exam.errOpen")}</p>;
  }
  if (!(await user)) redirect(`/dang-nhap?next=/thi/${sessionId}`);
  if (!session) notFound();
  if (session.submitted_at || /SUBMITTED|SCORED|COMPLETED/i.test(session.status)) redirect(`/thi/${sessionId}/ket-qua`);
  const identity = await checkinIdentity();
  const resume = Boolean(session.started_at && (await cookies()).has(`ci_${sessionId}`));
  return <ProctoredExam session={session} serverNow={Date.now()} identity={identity} resume={resume} />;
}
