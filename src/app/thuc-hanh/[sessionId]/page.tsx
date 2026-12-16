import Link from "next/link";
import { notFound } from "next/navigation";
import { examErrorText, getT } from "@/i18n/server";
import { loadPractical, taskSlots } from "@/lib/exam/practical";
import { Proctored } from "@/app/thi/[sessionId]/proctored-exam";
import { PracticalRunner } from "./practical-runner";
import { checkinIdentity } from "@/lib/candidate/profile";

export async function generateMetadata() {
  return { title: `${(await getT()).t("prac.title")}` };
}

export default async function PracticalSessionPage({ params, searchParams }: { params: Promise<{ sessionId: string }>; searchParams: Promise<{ partial?: string }> }) {
  const { sessionId } = await params;
  const { partial } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) notFound();
  const { t } = await getT();
  let s;
  try {
    s = await loadPractical(sessionId);
  } catch (e) {
    return <p className="card text-red-700">{await examErrorText(e, "exam.errOpen")}</p>;
  }
  if (!s) notFound();
  if (s.submission?.submitted_at || s.status === "submitted")
    return (
      <div className="card mx-auto max-w-xl space-y-3">
        <h1 className="text-xl font-bold">{t("prac.submittedTitle")}</h1>
        <p className="text-slate-600">{t("prac.submittedText")}</p>
        <Link className="btn" href="/chung-chi">{t("cred.mine")}</Link>
      </div>
    );
  return (
    <Proctored sessionId={s.session_id} mode="practical" identity={await checkinIdentity()}>
      {partial && <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t("prac.partialDone")}</p>}
      <PracticalRunner session={s} slots={taskSlots(s)} serverNow={Date.now()} />
    </Proctored>
  );
}
