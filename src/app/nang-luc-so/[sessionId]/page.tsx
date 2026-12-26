import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { checkinIdentity } from "@/lib/candidate/profile";
import { getT } from "@/i18n/server";
import { loadResult, loadRoom, nlsError, publicPrograms } from "@/lib/nls/api";
import { UUID } from "@/lib/rpc-error";
import { ExamRoom } from "./room";
import { ResultCard } from "./result-card";

export async function generateMetadata() {
  return { title: (await getT()).t("nl.title"), robots: { index: false } };
}

export default async function DigitalPaper({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId)) notFound();
  if (!(await getSessionUser())) redirect(`/dang-nhap?next=/nang-luc-so/${sessionId}`);
  try {
    const room = await loadRoom(sessionId);
    if (room.state === "MARKING" || room.state === "DONE") {
      const [view, programs] = await Promise.all([loadResult(sessionId), publicPrograms()]);
      return <ResultCard view={view} program={programs.find((p) => p.code === view.program)!} />;
    }
    const supervised = room.kind === "CERTIFICATION";
    const [identity, jar] = await Promise.all([supervised ? checkinIdentity() : null, cookies()]);
    // The practical part has its own check-in; only a paper whose clock runs is resumed without one.
    const running = room.state === "PRACTICAL" || room.state === "THEORY";
    const resume = Boolean(running && jar.has(`ci_${sessionId}`));
    return <ExamRoom key={room.state} room={room} serverNow={Date.now()} identity={identity} resume={resume} />;
  } catch (e) {
    return <p className="card text-red-700">{await nlsError(e)}</p>;
  }
}
