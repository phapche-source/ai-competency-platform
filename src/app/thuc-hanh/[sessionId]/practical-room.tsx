"use client";
import { useState } from "react";
import { Proctored, StartClock } from "@/app/thi/[sessionId]/proctored-exam";
import type { CheckinIdentity } from "@/lib/candidate/profile";
import type { PracticalPaper } from "@/lib/exam/open-practical";
import { beginPracticalAction } from "../actions";
import { PracticalRunner } from "./practical-runner";

/** Device test and check-in first; only then does the clock start and the paper open. */
export function PracticalRoom({ paper, identity, serverNow, resume, children }: {
  paper: PracticalPaper; identity: CheckinIdentity; serverNow: number; resume: boolean; children?: React.ReactNode;
}) {
  const [begun, setBegun] = useState<PracticalPaper | null>(null);
  const cur = begun ?? paper;
  return (
    <Proctored sessionId={paper.session.session_id} mode="practical" identity={identity} serverNow={serverNow} resume={resume}>
      {children}
      {cur.session.started_at ? <PracticalRunner session={cur.session} slots={cur.slots} policy={cur.policy} />
        : <StartClock sessionId={paper.session.session_id} begin={beginPracticalAction} onStarted={setBegun} />}
    </Proctored>
  );
}
