"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ExamRunner } from "@/app/thi/[sessionId]/exam-runner";
import { Proctored, StartClock } from "@/app/thi/[sessionId]/proctored-exam";
import { ExamClock } from "@/components/exam-clock";
import type { MessageKey } from "@/i18n/config";
import { useT } from "@/i18n/client";
import type { CheckinIdentity } from "@/lib/candidate/profile";
import type { Room } from "@/lib/nls/types";
import { beginPracticalAction, beginTheoryAction } from "../actions";
import { TaskRunner } from "./task-runner";

const API = "/api/nang-luc-so";
const never = () => () => {};

/**
 * Self-check: no supervision. Progress test: leaving the page is recorded, no camera.
 * Certification: device test, check-in photo, camera and periodic photos.
 */
export function ExamRoom({ room: first, serverNow, identity, resume }: { room: Room; serverNow: number; identity: CheckinIdentity | null; resume: boolean }) {
  const [room, setRoom] = useState(first);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const id = room.session_id;
  const practical = first.state === "PRACTICAL_READY" || first.state === "PRACTICAL";
  const body = room.state === "THEORY" ? <ExamRunner session={room} api={API} />
    : room.state === "PRACTICAL" ? <TaskRunner room={room} api={API} />
    : practical || !identity ? <Intro room={room} practical={practical} onStarted={setRoom} />
    // The check-in was the last step before the theory paper, so the clock starts at once.
    : <StartClock sessionId={id} begin={beginTheoryAction} onStarted={setRoom} />;

  if (identity)
    return (
      <Proctored sessionId={id} mode={practical ? "practical" : "theory"} identity={identity} serverNow={serverNow} resume={resume} api={API} snapshotMs={room.snapshot_seconds * 1000}>
        {body}
      </Proctored>
    );
  const open = room.state === "THEORY" || room.state === "PRACTICAL";
  // After a reload the paper needs the clock and the unsent answers of this browser, so the server does not draw it.
  if (open && !inBrowser) return null;
  return (
    <ExamClock serverNow={serverNow}>
      {room.kind === "PROGRESS" && open && <LeaveWatch sessionId={id} info={practical} />}
      <div {...(open ? { "data-exam-room": true } : {})}>{body}</div>
    </ExamClock>
  );
}

function Intro({ room, practical, onStarted }: { room: Room; practical: boolean; onStarted: (r: Room) => void }) {
  const { t } = useT();
  const [go, setGo] = useState(false);
  if (go) return <StartClock sessionId={room.session_id} begin={practical ? beginPracticalAction : beginTheoryAction} onStarted={onStarted} />;
  return (
    <div className="card mx-auto max-w-xl space-y-4">
      <h1 className="text-xl font-bold">{t(practical ? "nl.partPractical" : "nl.partTheory")}</h1>
      <p className="text-sm text-slate-600">{room.program} · {t(`nl.kind.${room.kind}` as MessageKey)} · {room.code}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
        <li>{t("nl.timeFor", { n: practical ? room.practical_minutes : room.minutes })}</li>
        <li>{t(`nl.watch.${room.kind}` as MessageKey)}</li>
        {!practical && room.practical_minutes > 0 && <li>{t("nl.thenPractical", { n: room.practical_minutes })}</li>}
        {practical && <li>{t("nl.aiRules")}</li>}
      </ul>
      <button type="button" className="btn" onClick={() => setGo(true)}>{t("nl.begin")}</button>
    </div>
  );
}

/** Records that the candidate left the page. No camera, no microphone. */
function LeaveWatch({ sessionId, info }: { sessionId: string; info: boolean }) {
  const { t } = useT();
  const [count, setCount] = useState(0);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      setCount((c) => c + 1);
      const fd = new FormData();
      fd.set("type", "TAB_SWITCH");
      fd.set("detail", JSON.stringify({ reason: "hidden", at: new Date().toISOString(), ...(info ? { severity: "info" } : {}) }));
      void fetch(`${API}/${sessionId}/giam-sat`, { method: "POST", body: fd, keepalive: true }).catch(() => {});
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [sessionId, info]);
  return <p className="mb-3 text-xs text-slate-500">{t("nl.leaveNote")}{count > 0 && !info ? <b className="ml-1 text-amber-800">{t("nl.leaveCount", { n: count })}</b> : null}</p>;
}
