import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { examErrorText, getT } from "@/i18n/server";
import { openPractical } from "@/lib/exam/open-practical";
import { PracticalRoom } from "./practical-room";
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
  let paper;
  try {
    paper = await openPractical(sessionId);
  } catch (e) {
    return <p className="card text-red-700">{await examErrorText(e, "exam.errOpen")}</p>;
  }
  if (!paper) notFound();
  const s = paper.session;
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
      final: { state: "AWAITING_RATERS", tasks: paper.slots.map((x) => ({ seq: x.seq, marks: x.marks, status: "submitted", state: "AWAITING_RATERS" })) },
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
          <Link className="btn-ghost" href={`/thuc-hanh/bien-nhan/${s.session_id}`}>{t("pf.receipt")}</Link>
          <Link className="btn-ghost" href="/ket-qua">{t("result.all")}</Link>
          <Link className="btn-ghost" href="/chung-chi">{t("cred.mine")}</Link>
        </div>
      </div>
    );
  }
  const identity = await checkinIdentity();
  const resume = Boolean(s.started_at && (await cookies()).has(`ci_${sessionId}`));
  return (
    <PracticalRoom paper={paper} identity={identity} serverNow={Date.now()} resume={resume}>
      {partial && <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t("prac.partialDone")}</p>}
    </PracticalRoom>
  );
}
