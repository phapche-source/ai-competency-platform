import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { examErrorText, getT, getLocale } from "@/i18n/server";
import { overlayPractical, sessionTranslations } from "@/lib/exam/translations";
import { loadPractical, taskSlots } from "@/lib/exam/practical";
import { Proctored } from "@/app/thi/[sessionId]/proctored-exam";
import { PracticalRunner } from "./practical-runner";
import { checkinIdentity } from "@/lib/candidate/profile";
import { myPracticalResults, type MyPracticalResult } from "@/lib/exam/results";
import { PracticalResult } from "../practical-result";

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
  if (s.submission?.submitted_at || s.status === "submitted") {
    let r: MyPracticalResult | undefined;
    let notReady = false;
    try {
      r = (await myPracticalResults())?.find((x) => x.session_id === s.session_id);
    } catch {
      notReady = true;
    }
    // Until the results RPC is live, show what the session itself knows: every part is waiting for raters.
    r ??= {
      session_id: s.session_id, level: s.level, test_only: s.test_only, submitted_at: s.submission?.submitted_at ?? null,
      final: { state: "AWAITING_RATERS", tasks: taskSlots(s).map((x) => ({ seq: x.seq, marks: x.marks, status: "submitted", state: "AWAITING_RATERS" })) },
    };
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="card space-y-1">
          <h1 className="text-xl font-bold">{t("prac.submittedTitle")}</h1>
          <p className="text-slate-600">{t("prac.submittedText")}</p>
        </div>
        <PracticalResult r={r} />
        {notReady && <p className="text-xs text-slate-500">{t("pres.notReady")}</p>}
        <div className="flex flex-wrap gap-2">
          <Link className="btn-ghost" href="/ket-qua">{t("result.all")}</Link>
          <Link className="btn-ghost" href="/chung-chi">{t("cred.mine")}</Link>
        </div>
      </div>
    );
  }
  overlayPractical(s, await sessionTranslations(sessionId, await getLocale()));
  const identity = await checkinIdentity();
  const resume = (await cookies()).has(`ci_${sessionId}`);
  return (
    <Proctored sessionId={s.session_id} mode="practical" identity={identity} serverNow={Date.now()} resume={resume}>
      {partial && <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t("prac.partialDone")}</p>}
      <PracticalRunner session={s} slots={taskSlots(s)} />
    </Proctored>
  );
}
